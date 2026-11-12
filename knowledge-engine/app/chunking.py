"""文本切块：按段落累积到 CHUNK_SIZE，超长段落按窗口硬切并保留重叠。"""

import re

from . import config

_BLANK_LINES = re.compile(r"\n\s*\n")


def _split_long(paragraph: str, size: int, overlap: int) -> list[str]:
    pieces: list[str] = []
    start = 0
    while start < len(paragraph):
        end = min(start + size, len(paragraph))
        pieces.append(paragraph[start:end])
        if end == len(paragraph):
            break
        start = end - overlap
    return pieces


def chunk_text(
    text: str, size: int = config.CHUNK_SIZE, overlap: int = config.CHUNK_OVERLAP
) -> list[str]:
    """把正文切成若干段；空文本返回空列表。"""
    paragraphs = [p.strip() for p in _BLANK_LINES.split(text) if p.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        if len(paragraph) > size:
            if current:
                chunks.append(current)
                current = ""
            chunks.extend(_split_long(paragraph, size, overlap))
            continue
        candidate = f"{current}\n\n{paragraph}" if current else paragraph
        if len(candidate) > size:
            chunks.append(current)
            # 段落边界切开时带上上一段末尾，避免跨段的句子被截断后搜不到
            tail = current[-overlap:] if overlap else ""
            current = f"{tail}\n\n{paragraph}" if tail else paragraph
        else:
            current = candidate
    if current:
        chunks.append(current)
    return chunks
