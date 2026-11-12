"""本地 embedding 模型（fastembed）。进程内单例，首次加载时下载到 .cache/fastembed。"""

import threading

from fastembed import TextEmbedding

from . import config

_model: TextEmbedding | None = None
_lock = threading.Lock()


def get_model() -> TextEmbedding:
    global _model
    with _lock:
        if _model is None:
            _model = TextEmbedding(
                config.EMBEDDING_MODEL, cache_dir=str(config.CACHE_DIR / "fastembed")
            )
        return _model


def embed(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    return [vector.tolist() for vector in get_model().embed(texts)]


def is_ready() -> bool:
    return _model is not None
