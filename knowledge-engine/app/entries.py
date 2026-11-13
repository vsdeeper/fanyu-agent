"""条目与附件的读写。条目、附件记录、片段、向量和全文索引在一个事务里一起写入或删除。"""

import json
import logging
import re
import shutil
import sqlite3
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from . import chunking, config, db, embedding, fulltext, vector_store
from .schemas import EntryIn

_SAFE_ID = re.compile(r"^[A-Za-z0-9]+$")
_SAFE_EXT = re.compile(r"^\.[A-Za-z0-9]{1,8}$")
_MARKDOWN_NOISE = re.compile(r"!\[[^\]]*\]\([^)]*\)|[#>*_`~|-]+")
_MARKDOWN_LINK = re.compile(r"\[([^\]]*)\]\([^)]*\)")
_WHITESPACE = re.compile(r"\s+")

logger = logging.getLogger("knowledge-engine")


class EntryNotFound(Exception):
    pass


class InvalidEntry(Exception):
    pass


class EntryEdited(Exception):
    """条目在知识库里改过，再次添加需要确认覆盖。"""


@dataclass
class UploadedAsset:
    kind: str
    file_name: str
    media_type: str
    description: str
    data: bytes


@dataclass
class _ChunkDraft:
    source_kind: str
    asset_id: str | None
    text: str


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def new_id() -> str:
    return uuid.uuid4().hex


def is_safe_id(value: str) -> bool:
    return bool(_SAFE_ID.match(value))


def to_plain_text(text: str) -> str:
    """粗略去掉 Markdown 标记，换行和连续空白合成一个空格。"""
    plain = _MARKDOWN_LINK.sub(r"\1", text)
    plain = _MARKDOWN_NOISE.sub(" ", plain)
    return _WHITESPACE.sub(" ", plain).strip()


def make_excerpt(text: str, limit: int = config.EXCERPT_CHARS) -> str:
    """列表摘要：纯文本的前 limit 个字。"""
    plain = to_plain_text(text)
    return plain if len(plain) <= limit else plain[:limit] + "…"


def _entry_dir(entry_id: str) -> Path:
    return config.assets_root() / entry_id


def _stored_name(asset_id: str, file_name: str) -> str:
    ext = Path(file_name).suffix.lower()
    return f"{asset_id}{ext}" if _SAFE_EXT.match(ext) else asset_id


def _summary_from_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "title": row["title"],
        "question": row["question"],
        "excerpt": make_excerpt(row["content"]),
        "chatId": row["chat_id"],
        "messageId": row["message_id"],
        "imageCount": row["image_count"],
        "documentCount": row["document_count"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


_SUMMARY_SELECT = """
SELECT e.*,
  (SELECT COUNT(*) FROM assets a WHERE a.entry_id = e.id AND a.kind = 'image') AS image_count,
  (SELECT COUNT(*) FROM assets a WHERE a.entry_id = e.id AND a.kind = 'document') AS document_count
FROM entries e
"""


def _asset_from_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "kind": row["kind"],
        "fileName": row["file_name"],
        "mediaType": row["media_type"],
        "byteSize": row["byte_size"],
        "description": row["description"],
    }


def _build_content_chunks(question: str, content: str) -> list[_ChunkDraft]:
    """提问和正文的片段，source_kind 都记为 content。"""
    drafts: list[_ChunkDraft] = []
    if question.strip():
        drafts.append(_ChunkDraft("content", None, question.strip()))
    drafts.extend(_ChunkDraft("content", None, c) for c in chunking.chunk_text(content))
    return drafts


def _build_chunks(payload: EntryIn, assets: list[tuple[str, UploadedAsset]]) -> list[_ChunkDraft]:
    drafts = _build_content_chunks(payload.question, payload.content)
    for asset_id, asset in assets:
        if asset.kind == "image":
            if asset.description.strip():
                drafts.append(_ChunkDraft("image", asset_id, asset.description.strip()))
            continue
        text = asset.data.decode("utf-8", errors="ignore")
        drafts.extend(_ChunkDraft("document", asset_id, c) for c in chunking.chunk_text(text))
    return drafts


def _delete_chunks(conn: sqlite3.Connection, entry_id: str, source_kind: str | None = None) -> None:
    """删除条目的片段及其全文索引和向量；给了 source_kind 时只删这一类。"""
    where = "entry_id = ?" + (" AND source_kind = ?" if source_kind else "")
    params = (entry_id, source_kind) if source_kind else (entry_id,)
    ids = [row[0] for row in conn.execute(f"SELECT id FROM chunks WHERE {where}", params)]
    if not ids:
        return
    fulltext.delete(conn, ids)
    vector_store.delete(conn, ids)
    conn.execute(f"DELETE FROM chunks WHERE {where}", params)


def _insert_chunks(
    conn: sqlite3.Connection, entry_id: str, drafts: list[_ChunkDraft], vectors: list[list[float]]
) -> None:
    for draft, vector in zip(drafts, vectors, strict=True):
        cursor = conn.execute(
            "INSERT INTO chunks(entry_id, source_kind, asset_id, text) VALUES (?, ?, ?, ?)",
            (entry_id, draft.source_kind, draft.asset_id, draft.text),
        )
        chunk_id = int(cursor.lastrowid)
        fulltext.insert(conn, chunk_id, draft.text)
        vector_store.insert(conn, chunk_id, vector)


def _find_by_message(conn: sqlite3.Connection, message_id: str) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT id, content_edited FROM entries WHERE message_id = ?", (message_id,)
    ).fetchone()


def _check_overwrite(row: sqlite3.Row | None, overwrite: bool) -> None:
    """
    正文在知识库里改过且没有确认覆盖时抛 EntryEdited。覆盖保留标题，所以只改标题不用确认。
    不能用 updated_at > created_at 判断：改标题和每次再添加都会刷新 updated_at，会误弹覆盖确认。
    """
    if row and not overwrite and row["content_edited"]:
        raise EntryEdited(row["id"])


def _write_asset_files(entry_id: str, assets: list[tuple[str, UploadedAsset]]) -> list[Path]:
    """把新附件写进条目目录，返回写入的文件；中途失败时删掉已写的再抛出。"""
    target = _entry_dir(entry_id)
    target.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    try:
        for asset_id, upload in assets:
            path = target / _stored_name(asset_id, upload.file_name)
            path.write_bytes(upload.data)
            written.append(path)
    except BaseException:
        _remove_files(written)
        raise
    return written


def _move_asset_files(files: list[Path], entry_id: str) -> list[Path]:
    """并发下条目 id 与预查结果不同时，把已写入的附件挪到实际条目的目录。"""
    target = _entry_dir(entry_id)
    target.mkdir(parents=True, exist_ok=True)
    moved: list[Path] = []
    for path in files:
        dest = target / path.name
        path.replace(dest)
        moved.append(dest)
    if files:
        try:
            files[0].parent.rmdir()
        except OSError:
            pass
    return moved


def _remove_files(files: list[Path]) -> None:
    for path in files:
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.warning("删除附件失败: %s", path)


def _prune_asset_dir(entry_id: str, keep: set[str]) -> None:
    """删掉条目目录里不在 keep 中的旧附件；删不掉只留下孤儿文件，不影响条目。"""
    target = _entry_dir(entry_id)
    if not target.is_dir():
        return
    _remove_files([p for p in target.iterdir() if p.is_file() and p.name not in keep])


def upsert_entry(payload: EntryIn, uploads: list[UploadedAsset]) -> tuple[dict, bool]:
    """
    按 messageId 新增或更新条目。更新时保留原 id、标题和创建时间，附件与片段整体重写。
    条目改过且 payload.overwrite 为假时抛 EntryEdited。返回 (条目详情, 是否新建)。
    """
    if not payload.content.strip() and not uploads:
        raise InvalidEntry("正文和附件不能都为空")

    with db.open_conn() as conn:
        found = _find_by_message(conn, payload.messageId)
    # 向量化之前先拦下来，避免白做 embedding
    _check_overwrite(found, payload.overwrite)

    assets = [(new_id(), upload) for upload in uploads]
    drafts = _build_chunks(payload, assets)
    # 向量化放在事务外，避免长时间占着写锁
    vectors = embedding.embed([d.text for d in drafts])

    # 新附件文件名都带新的 asset_id，与旧文件不冲突，可以在提交前直接写进条目目录；
    # 提交后再删旧文件。不能先删目录再换：提交后删换失败会让库里的附件全部指向不存在的文件
    entry_id = found["id"] if found else new_id()
    written = _write_asset_files(entry_id, assets)
    try:
        now = now_iso()
        with db.write_tx() as conn:
            existing = _find_by_message(conn, payload.messageId)
            _check_overwrite(existing, payload.overwrite)
            actual_id = existing["id"] if existing else (new_id() if found else entry_id)
            if actual_id != entry_id:
                written = _move_asset_files(written, actual_id)
                entry_id = actual_id
            sources = json.dumps([s.model_dump() for s in payload.sources], ensure_ascii=False)
            if existing:
                _delete_chunks(conn, entry_id)
                conn.execute("DELETE FROM assets WHERE entry_id = ?", (entry_id,))
                conn.execute(
                    "UPDATE entries SET content = ?, question = ?, sources = ?, chat_id = ?, updated_at = ?,"
                    " content_edited = 0 WHERE id = ?",
                    (payload.content, payload.question, sources, payload.chatId, now, entry_id),
                )
            else:
                conn.execute(
                    "INSERT INTO entries(id, title, content, question, sources, chat_id, message_id,"
                    " created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        entry_id,
                        payload.title.strip(),
                        payload.content,
                        payload.question,
                        sources,
                        payload.chatId,
                        payload.messageId,
                        now,
                        now,
                    ),
                )
            for position, (asset_id, upload) in enumerate(assets):
                conn.execute(
                    "INSERT INTO assets(id, entry_id, kind, file_name, stored_name, media_type,"
                    " byte_size, description, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        asset_id,
                        entry_id,
                        upload.kind,
                        upload.file_name,
                        _stored_name(asset_id, upload.file_name),
                        upload.media_type,
                        len(upload.data),
                        upload.description,
                        position,
                    ),
                )
            _insert_chunks(conn, entry_id, drafts, vectors)
    except BaseException:
        _remove_files(written)
        raise

    _prune_asset_dir(entry_id, {path.name for path in written})
    return get_entry(entry_id), existing is None


def list_entries(page: int, page_size: int) -> dict:
    """分页列表，按更新时间倒序。"""
    with db.open_conn() as conn:
        total = conn.execute("SELECT COUNT(*) FROM entries").fetchone()[0]
        rows = conn.execute(
            _SUMMARY_SELECT + " ORDER BY e.updated_at DESC LIMIT ? OFFSET ?",
            (page_size, (page - 1) * page_size),
        ).fetchall()
    return {"items": [_summary_from_row(r) for r in rows], "total": total}


def get_summaries(conn: sqlite3.Connection, entry_ids: list[str]) -> dict[str, dict]:
    if not entry_ids:
        return {}
    placeholders = ",".join("?" for _ in entry_ids)
    rows = conn.execute(_SUMMARY_SELECT + f" WHERE e.id IN ({placeholders})", entry_ids).fetchall()
    return {row["id"]: _summary_from_row(row) for row in rows}


def get_entry(entry_id: str) -> dict:
    """条目全文与附件列表；不存在抛 EntryNotFound。"""
    with db.open_conn() as conn:
        row = conn.execute(_SUMMARY_SELECT + " WHERE e.id = ?", (entry_id,)).fetchone()
        if not row:
            raise EntryNotFound(entry_id)
        assets = conn.execute(
            "SELECT * FROM assets WHERE entry_id = ? ORDER BY position", (entry_id,)
        ).fetchall()
    detail = _summary_from_row(row)
    detail["content"] = row["content"]
    detail["sources"] = json.loads(row["sources"] or "[]")
    detail["assets"] = [_asset_from_row(a) for a in assets]
    return detail


def update_entry(entry_id: str, title: str | None, content: str | None) -> dict:
    """
    修改标题和/或正文。标题不参与检索，只改列；改正文时重建提问和正文的片段与向量，
    图片和文档片段不动。正文为空且没有附件抛 InvalidEntry，条目不存在抛 EntryNotFound。
    """
    drafts: list[_ChunkDraft] = []
    vectors: list[list[float]] = []
    if content is not None:
        with db.open_conn() as conn:
            row = conn.execute(
                "SELECT question, (SELECT COUNT(*) FROM assets a WHERE a.entry_id = e.id) AS asset_count"
                " FROM entries e WHERE e.id = ?",
                (entry_id,),
            ).fetchone()
        if not row:
            raise EntryNotFound(entry_id)
        if not content.strip() and row["asset_count"] == 0:
            raise InvalidEntry("正文和附件不能都为空")
        drafts = _build_content_chunks(row["question"], content)
        # 向量化放在事务外，避免长时间占着写锁
        vectors = embedding.embed([d.text for d in drafts])

    with db.write_tx() as conn:
        now = now_iso()
        if title is not None:
            cursor = conn.execute(
                "UPDATE entries SET title = ?, updated_at = ? WHERE id = ?",
                (title.strip(), now, entry_id),
            )
            if cursor.rowcount == 0:
                raise EntryNotFound(entry_id)
        if content is not None:
            cursor = conn.execute(
                "UPDATE entries SET content = ?, updated_at = ?, content_edited = 1 WHERE id = ?",
                (content, now, entry_id),
            )
            if cursor.rowcount == 0:
                raise EntryNotFound(entry_id)
            _delete_chunks(conn, entry_id, "content")
            _insert_chunks(conn, entry_id, drafts, vectors)
    return get_entry(entry_id)


def delete_entry(entry_id: str) -> None:
    """删除条目、片段、附件记录和附件目录。"""
    with db.write_tx() as conn:
        _delete_chunks(conn, entry_id)
        cursor = conn.execute("DELETE FROM entries WHERE id = ?", (entry_id,))
        if cursor.rowcount == 0:
            raise EntryNotFound(entry_id)
    if is_safe_id(entry_id):
        shutil.rmtree(_entry_dir(entry_id), ignore_errors=True)


def get_asset_file(entry_id: str, asset_id: str) -> tuple[Path, str, str, str]:
    """返回 (文件路径, mediaType, 原文件名, kind)；不存在抛 EntryNotFound。"""
    if not is_safe_id(entry_id) or not is_safe_id(asset_id):
        raise EntryNotFound(asset_id)
    with db.open_conn() as conn:
        row = conn.execute(
            "SELECT * FROM assets WHERE id = ? AND entry_id = ?", (asset_id, entry_id)
        ).fetchone()
    if not row:
        raise EntryNotFound(asset_id)
    path = _entry_dir(entry_id) / row["stored_name"]
    if not path.is_file():
        raise EntryNotFound(asset_id)
    return path, row["media_type"], row["file_name"], row["kind"]


def rebuild_vectors_if_model_changed(conn: sqlite3.Connection) -> int:
    """库里记录的 embedding 模型与当前配置不同时，重建全部向量；返回重建的片段数。"""
    recorded = db.get_meta(conn, "embedding_model")
    if recorded == config.EMBEDDING_MODEL:
        return 0
    rows = conn.execute("SELECT id, text FROM chunks ORDER BY id").fetchall()
    with db.write_lock:
        conn.execute("BEGIN")
        try:
            vector_store.drop_table(conn)
            vector_store.ensure_table(conn)
            batch = 64
            for start in range(0, len(rows), batch):
                part = rows[start : start + batch]
                vectors = embedding.embed([r["text"] for r in part])
                for row, vector in zip(part, vectors, strict=True):
                    vector_store.insert(conn, int(row["id"]), vector)
            db.set_meta(conn, "embedding_model", config.EMBEDDING_MODEL)
            conn.commit()
        except BaseException:
            conn.rollback()
            raise
    return len(rows)
