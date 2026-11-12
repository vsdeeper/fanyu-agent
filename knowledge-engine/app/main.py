"""知识库引擎 HTTP 入口。只监听本机，由 Next.js 的 /api/knowledge 转发调用。"""

import logging
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import ValidationError

from . import config, db, embedding, entries, fulltext, search
from .schemas import EntryIn, EntryPatchIn, SearchIn

MAX_UPLOAD_BYTES = 30 * 1024 * 1024

logger = logging.getLogger("knowledge-engine")


def self_check() -> dict:
    """加载 sqlite-vec、初始化表结构、加载 embedding 模型；任一步失败直接抛出。"""
    fulltext.init()
    with db.open_conn() as conn:
        db.init_schema(conn)
        version = db.sqlite_vec_version(conn)
        embedding.get_model()
        rebuilt = entries.rebuild_vectors_if_model_changed(conn)
    if rebuilt:
        logger.warning("embedding 模型已变更，已重建 %d 段向量", rebuilt)
    return {"sqliteVec": version, "model": config.EMBEDDING_MODEL, "dataDir": str(config.data_dir())}


@asynccontextmanager
async def lifespan(app_: FastAPI):
    info = self_check()
    app_.state.info = info
    logger.info("knowledge-engine ready: %s", info)
    yield


app = FastAPI(title="fanyu knowledge-engine", lifespan=lifespan)


def _not_found() -> HTTPException:
    return HTTPException(status_code=404, detail="not_found")


def _payload_error(err: ValidationError) -> str:
    """校验失败的原因：附件数超过上限单独区分，方便 Next.js 给出具体提示。"""
    for item in err.errors():
        if item["loc"][:1] == ("assets",) and item["type"] == "too_long":
            return "too_many_assets"
    return "invalid_payload"


@app.get("/health")
def health() -> dict:
    """只读检查：能打开库并调用 sqlite-vec；建表和重建向量只在启动时做。"""
    try:
        with db.open_conn() as conn:
            db.sqlite_vec_version(conn)
    except Exception as err:  # noqa: BLE001 - 自检要把任何失败都报出来
        logger.exception("health check failed")
        raise HTTPException(status_code=503, detail=f"health_check_failed: {err}") from err
    return {"ok": True, "modelReady": embedding.is_ready(), **app.state.info}


@app.post("/entries")
def create_entry(
    payload: Annotated[str, Form()],
    files: Annotated[list[UploadFile] | None, File()] = None,
) -> dict:
    try:
        data = EntryIn.model_validate_json(payload)
    except ValidationError as err:
        raise HTTPException(status_code=400, detail=_payload_error(err)) from err
    uploads_in = files or []
    if len(uploads_in) != len(data.assets):
        raise HTTPException(status_code=400, detail="asset_count_mismatch")

    uploads: list[entries.UploadedAsset] = []
    total = 0
    for meta, upload in zip(data.assets, uploads_in, strict=True):
        content = upload.file.read()
        total += len(content)
        if total > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="payload_too_large")
        uploads.append(
            entries.UploadedAsset(
                kind=meta.kind,
                file_name=meta.fileName,
                media_type=meta.mediaType,
                description=meta.description,
                data=content,
            )
        )
    try:
        entry, created = entries.upsert_entry(data, uploads)
    except entries.InvalidEntry as err:
        raise HTTPException(status_code=400, detail="empty_entry") from err
    except entries.EntryEdited as err:
        raise HTTPException(status_code=409, detail="entry_edited") from err
    return {"entry": entry, "created": created}


@app.get("/entries")
def list_entries(
    page: Annotated[int, Query(ge=1)] = 1,
    pageSize: Annotated[int, Query(ge=1, le=100)] = 20,
) -> dict:
    return entries.list_entries(page, pageSize)


@app.get("/entries/{entry_id}")
def get_entry(entry_id: str) -> dict:
    try:
        return entries.get_entry(entry_id)
    except entries.EntryNotFound as err:
        raise _not_found() from err


@app.patch("/entries/{entry_id}")
def patch_entry(entry_id: str, body: EntryPatchIn) -> dict:
    try:
        return entries.update_entry(entry_id, body.title, body.content)
    except entries.EntryNotFound as err:
        raise _not_found() from err
    except entries.InvalidEntry as err:
        raise HTTPException(status_code=400, detail="empty_entry") from err


@app.delete("/entries/{entry_id}")
def delete_entry(entry_id: str) -> dict:
    try:
        entries.delete_entry(entry_id)
    except entries.EntryNotFound as err:
        raise _not_found() from err
    return {"ok": True}


@app.get("/entries/{entry_id}/assets/{asset_id}")
def get_asset(entry_id: str, asset_id: str) -> FileResponse:
    try:
        path, media_type, file_name, kind = entries.get_asset_file(entry_id, asset_id)
    except entries.EntryNotFound as err:
        raise _not_found() from err
    return FileResponse(
        path,
        media_type=media_type,
        filename=file_name,
        content_disposition_type="attachment" if kind == "document" else "inline",
    )


@app.post("/search")
def search_entries(body: SearchIn) -> dict:
    return {"hits": search.search(body.query, body.topK)}


@app.post("/maintenance/vacuum")
def vacuum() -> dict:
    with db.write_lock, db.open_conn() as conn:
        conn.execute("VACUUM")
    return {"ok": True}
