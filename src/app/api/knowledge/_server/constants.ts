/** 知识库引擎地址；引擎只监听本机 */
export const KNOWLEDGE_ENGINE_URL = 'http://127.0.0.1:8765';

export const KNOWLEDGE_ENGINE_TIMEOUT_MS = 15_000;

/** 添加条目要切块并向量化，长文档会慢一些 */
export const KNOWLEDGE_ENGINE_WRITE_TIMEOUT_MS = 120_000;
