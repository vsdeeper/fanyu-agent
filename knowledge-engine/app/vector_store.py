"""sqlite-vec 的全部 SQL 集中在这里；升级 sqlite-vec 或换向量库只改本模块。"""

import sqlite3
from collections.abc import Sequence

from sqlite_vec import serialize_float32

from . import config


def ensure_table(conn: sqlite3.Connection) -> None:
    conn.execute(
        f"CREATE VIRTUAL TABLE IF NOT EXISTS chunks_vec USING vec0("
        f"embedding float[{config.EMBEDDING_DIM}] distance_metric=cosine)"
    )


def drop_table(conn: sqlite3.Connection) -> None:
    conn.execute("DROP TABLE IF EXISTS chunks_vec")


def insert(conn: sqlite3.Connection, chunk_id: int, vector: Sequence[float]) -> None:
    conn.execute(
        "INSERT INTO chunks_vec(rowid, embedding) VALUES (?, ?)",
        (chunk_id, serialize_float32(list(vector))),
    )


def delete(conn: sqlite3.Connection, chunk_ids: Sequence[int]) -> None:
    conn.executemany("DELETE FROM chunks_vec WHERE rowid = ?", [(cid,) for cid in chunk_ids])


def knn(conn: sqlite3.Connection, vector: Sequence[float], k: int) -> list[tuple[int, float]]:
    """返回 (chunk_id, 余弦距离)，按距离升序；已过滤掉超过阈值的不相关结果。"""
    rows = conn.execute(
        "SELECT rowid, distance FROM chunks_vec WHERE embedding MATCH ? AND k = ? ORDER BY distance",
        (serialize_float32(list(vector)), k),
    ).fetchall()
    return [
        (int(row[0]), float(row[1])) for row in rows if float(row[1]) <= config.VECTOR_MAX_DISTANCE
    ]
