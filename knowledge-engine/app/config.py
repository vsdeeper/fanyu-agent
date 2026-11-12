"""引擎配置：数据目录解析与检索参数。数据目录与 Next.js 共用 data/local-config.json。"""

import json
from pathlib import Path

ENGINE_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = ENGINE_ROOT.parent
LOCAL_CONFIG_PATH = PROJECT_ROOT / "data" / "local-config.json"

CACHE_DIR = ENGINE_ROOT / ".cache"

# 换模型只改这两项；启动时发现库里记录的模型不同会自动重建向量
EMBEDDING_MODEL = "BAAI/bge-small-zh-v1.5"
EMBEDDING_DIM = 512

CHUNK_SIZE = 400
CHUNK_OVERLAP = 60

# 余弦距离 = 1 - 相似度。超过这个距离的向量结果不参与排序
VECTOR_MAX_DISTANCE = 0.55
# 只有向量命中、关键词没命中时，要更近才算相关：短口语问句之间（如「怎么样」与「这个角度不容易违规吧」）
# 相似度常在 0.52~0.56，和弱相关结果重叠，只靠一个阈值分不开
VECTOR_ONLY_MAX_DISTANCE = 0.4
RRF_K = 60
SEARCH_CANDIDATES = 100

EXCERPT_CHARS = 160
SNIPPET_CHARS = 200


def read_data_dir() -> Path:
    """读取 local-config.json 的 dataDir；相对路径按项目根目录解析。未配置时抛错。"""
    if not LOCAL_CONFIG_PATH.exists():
        raise RuntimeError("请先在应用配置中填写数据目录")
    raw = json.loads(LOCAL_CONFIG_PATH.read_text(encoding="utf-8"))
    data_dir = str(raw.get("dataDir", "")).strip() if isinstance(raw, dict) else ""
    if not data_dir:
        raise RuntimeError("请先在应用配置中填写数据目录")
    path = Path(data_dir)
    return path if path.is_absolute() else (PROJECT_ROOT / path).resolve()


_locked_data_dir: Path | None = None


def data_dir() -> Path:
    """
    数据目录。首次读到后锁定，改配置要重启引擎才换，与 Next.js 的 getDataDir 一致；
    否则 Next.js 还在旧目录读会话和图片时，知识库已经写到新目录。
    """
    global _locked_data_dir
    if _locked_data_dir is None:
        _locked_data_dir = read_data_dir()
    return _locked_data_dir


def knowledge_dir() -> Path:
    return data_dir() / "knowledge"


def db_path() -> Path:
    return knowledge_dir() / "knowledge.db"


def assets_root() -> Path:
    return knowledge_dir() / "assets"
