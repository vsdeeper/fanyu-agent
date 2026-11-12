"""混合检索：向量 KNN 与 FTS5 关键词各取候选，按 RRF 融合，同一条目只保留得分最高的片段。"""

from . import config, db, embedding, entries, fulltext, vector_store


def _snippet(text: str, query_tokens: list[str]) -> str:
    """在纯文本上截取：优先第一个命中关键词附近的文字，没有命中时取开头。"""
    limit = config.SNIPPET_CHARS
    text = entries.to_plain_text(text)
    lowered = text.lower()
    for token in query_tokens:
        index = lowered.find(token.lower())
        if index >= 0:
            start = max(0, index - 40)
            piece = text[start : start + limit]
            return ("…" if start > 0 else "") + piece + ("…" if start + limit < len(text) else "")
    return text if len(text) <= limit else text[:limit] + "…"


def search(query: str, top_k: int) -> list[dict]:
    """返回命中条目列表，每项含条目摘要、命中片段、命中位置和融合得分。"""
    query = query.strip()
    tokens = fulltext.query_tokens(query)
    # 全是停用词（如「怎么样」）时查询没有实际内容，向量检索只会按语气匹配到无关的短问句
    if not tokens:
        return []
    vector = embedding.embed([query])[0]

    with db.open_conn() as conn:
        vector_hits = vector_store.knn(conn, vector, config.SEARCH_CANDIDATES)
        keyword_hits = fulltext.search(conn, tokens, config.SEARCH_CANDIDATES)
        keyword_set = set(keyword_hits)

        scores: dict[int, float] = {}
        for rank, (chunk_id, distance) in enumerate(vector_hits):
            if chunk_id not in keyword_set and distance > config.VECTOR_ONLY_MAX_DISTANCE:
                continue
            scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (config.RRF_K + rank + 1)
        for rank, chunk_id in enumerate(keyword_hits):
            scores[chunk_id] = scores.get(chunk_id, 0.0) + 1.0 / (config.RRF_K + rank + 1)
        if not scores:
            return []

        placeholders = ",".join("?" for _ in scores)
        rows = conn.execute(
            f"SELECT id, entry_id, source_kind, asset_id, text FROM chunks WHERE id IN ({placeholders})",
            list(scores),
        ).fetchall()

        best: dict[str, tuple[float, dict]] = {}
        for row in rows:
            score = scores[int(row["id"])]
            current = best.get(row["entry_id"])
            if current is None or score > current[0]:
                best[row["entry_id"]] = (score, dict(row))

        ranked = sorted(best.items(), key=lambda item: item[1][0], reverse=True)[:top_k]
        summaries = entries.get_summaries(conn, [entry_id for entry_id, _ in ranked])

    hits: list[dict] = []
    for entry_id, (score, chunk) in ranked:
        summary = summaries.get(entry_id)
        if not summary:
            continue
        hits.append(
            {
                "entry": summary,
                "snippet": _snippet(chunk["text"], tokens),
                "sourceKind": chunk["source_kind"],
                "assetId": chunk["asset_id"],
                "score": round(score, 6),
            }
        )
    return hits
