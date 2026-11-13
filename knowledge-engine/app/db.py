"""SQLite 连接与表结构。每个请求单独开连接；写入经 write_lock 串行，事务内一起提交。"""

import sqlite3
import threading
from collections.abc import Iterator
from contextlib import contextmanager

import sqlite_vec

from . import config, vector_store

write_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  question TEXT NOT NULL DEFAULT '',
  sources TEXT NOT NULL DEFAULT '[]',
  chat_id TEXT NOT NULL,
  message_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  content_edited INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS entries_created_idx ON entries(created_at DESC);
CREATE INDEX IF NOT EXISTS entries_updated_idx ON entries(updated_at DESC);
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  file_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  media_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS assets_entry_idx ON assets(entry_id);
CREATE TABLE IF NOT EXISTS chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  source_kind TEXT NOT NULL,
  asset_id TEXT,
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chunks_entry_idx ON chunks(entry_id);
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(tokens, tokenize = 'unicode61 remove_diacritics 2');
"""


def connect() -> sqlite3.Connection:
    """打开知识库连接并加载 sqlite-vec。扩展加载失败会直接抛出。"""
    path = config.db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.enable_load_extension(True)
    sqlite_vec.load(conn)
    conn.enable_load_extension(False)
    # 不用 WAL：库要随云盘同步，-wal/-shm 残留会让同步拿到不完整的库
    conn.execute("PRAGMA journal_mode = DELETE")
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def open_conn() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


@contextmanager
def write_tx() -> Iterator[sqlite3.Connection]:
    """串行写事务：成功提交，异常回滚。"""
    with write_lock, open_conn() as conn:
        try:
            conn.execute("BEGIN")
            yield conn
            conn.commit()
        except BaseException:
            conn.rollback()
            raise


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)
    _add_content_edited_column(conn)
    vector_store.ensure_table(conn)
    conn.commit()


def _add_content_edited_column(conn: sqlite3.Connection) -> None:
    """
    旧库补 content_edited 列。旧库只能靠 updated_at > created_at 判断改过，分不清改的是标题还是正文，
    这类条目先按正文改过处理，宁可多问一次覆盖，也不悄悄冲掉用户改过的正文。
    """
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(entries)")}
    if "content_edited" in columns:
        return
    conn.execute("ALTER TABLE entries ADD COLUMN content_edited INTEGER NOT NULL DEFAULT 0")
    conn.execute("UPDATE entries SET content_edited = 1 WHERE updated_at > created_at")


def get_meta(conn: sqlite3.Connection, key: str) -> str | None:
    row = conn.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else None


def set_meta(conn: sqlite3.Connection, key: str, value: str) -> None:
    conn.execute(
        "INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        (key, value),
    )


def sqlite_vec_version(conn: sqlite3.Connection) -> str:
    return conn.execute("SELECT vec_version()").fetchone()[0]
