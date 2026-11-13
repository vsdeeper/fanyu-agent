import sqlite3

import sqlite_vec

from app import config, vector_store


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.enable_load_extension(True)
    sqlite_vec.load(conn)
    conn.enable_load_extension(False)
    vector_store.ensure_table(conn)
    return conn


def test_knn_drops_vectors_beyond_max_distance():
    conn = _conn()
    dim = config.EMBEDDING_DIM
    near = [1.0] + [0.0] * (dim - 1)
    orthogonal = [0.0, 1.0] + [0.0] * (dim - 2)
    vector_store.insert(conn, 1, near)
    vector_store.insert(conn, 2, orthogonal)

    hits = vector_store.knn(conn, near, 10)
    ids = [chunk_id for chunk_id, _distance in hits]
    assert ids == [1]
    conn.close()


def test_delete_removes_vector():
    conn = _conn()
    dim = config.EMBEDDING_DIM
    vector = [1.0] + [0.0] * (dim - 1)
    vector_store.insert(conn, 7, vector)
    vector_store.delete(conn, [7])
    assert vector_store.knn(conn, vector, 5) == []
    conn.close()
