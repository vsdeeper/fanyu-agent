"""FTS5 关键词索引。unicode61 不切中文，写入和查询前都先用 jieba 分词。"""

import re
import sqlite3
from collections.abc import Sequence

import jieba

from . import config

_WORD = re.compile(r"\w", re.UNICODE)

# 查询时去掉的虚词与口语词；只影响查询，不影响入库分词
STOPWORDS = frozenset(
    """
    的 地 得 了 着 过 吗 吧 呢 啊 呀 哦 嗯 么 嘛 呗 哈 啦
    是 不是 有 没有 在 和 与 或 及 跟 就 都 也 还 又 很 太 更 最 再 才
    我 你 他 她 它 我们 你们 他们 咱们 自己
    这 那 这个 那个 这些 那些 这样 那样 这么 那么 这里 那里
    怎么 怎么样 怎样 如何 什么 为什么 为何 哪 哪个 哪些 哪里 多少 几
    好不好 行不行 对不对 能不能 可不可以 要不要
    可以 能 会 要 想 请 帮 帮我 一下 一个 一些 下
    """.split()
)

jieba.dt.tmp_dir = str(config.CACHE_DIR)
jieba.setLogLevel(60)


def init() -> None:
    """预加载 jieba 词典，避免首个请求卡顿。"""
    config.CACHE_DIR.mkdir(parents=True, exist_ok=True)
    jieba.initialize()


def tokenize(text: str) -> list[str]:
    """搜索引擎模式分词，去掉纯标点与空白。"""
    return [t.strip() for t in jieba.cut_for_search(text) if t.strip() and _WORD.search(t)]


def query_tokens(query: str) -> list[str]:
    """查询用的关键词：分词后去重并去掉停用词。为空说明查询里没有实际内容。"""
    return [t for t in dict.fromkeys(tokenize(query)) if t.lower() not in STOPWORDS]


def insert(conn: sqlite3.Connection, chunk_id: int, text: str) -> None:
    conn.execute(
        "INSERT INTO chunks_fts(rowid, tokens) VALUES (?, ?)",
        (chunk_id, " ".join(tokenize(text))),
    )


def delete(conn: sqlite3.Connection, chunk_ids: Sequence[int]) -> None:
    conn.executemany("DELETE FROM chunks_fts WHERE rowid = ?", [(cid,) for cid in chunk_ids])


def search(conn: sqlite3.Connection, tokens: Sequence[str], limit: int) -> list[int]:
    """按 bm25 排序返回命中任一关键词的 chunk_id。"""
    if not tokens:
        return []
    expression = " OR ".join('"' + t.replace('"', '""') + '"' for t in tokens)
    rows = conn.execute(
        "SELECT rowid FROM chunks_fts WHERE chunks_fts MATCH ? ORDER BY rank LIMIT ?",
        (expression, limit),
    ).fetchall()
    return [int(row[0]) for row in rows]
