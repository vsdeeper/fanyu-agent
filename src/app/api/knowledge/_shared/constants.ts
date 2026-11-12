/** 标题长度上限，与引擎 schemas.MAX_TITLE_CHARS 一致 */
export const KNOWLEDGE_TITLE_MAX_CHARS = 120;

/** 正文长度上限，与引擎 schemas.MAX_CONTENT_CHARS 一致 */
export const KNOWLEDGE_CONTENT_MAX_CHARS = 200_000;

/** 单个条目的附件数上限，与引擎 schemas.MAX_ASSETS 一致 */
export const KNOWLEDGE_MAX_ASSETS = 20;

/** 默认标题取用户提问的前若干字 */
export const KNOWLEDGE_DEFAULT_TITLE_CHARS = 40;

/** 检索词长度上限，与引擎 schemas.SearchIn 一致 */
export const KNOWLEDGE_QUERY_MAX_CHARS = 500;

export const KNOWLEDGE_PAGE_SIZE = 20;
export const KNOWLEDGE_PAGE_SIZE_MAX = 100;
export const KNOWLEDGE_SEARCH_TOP_K = 20;

export const KNOWLEDGE_API_PATH = '/api/knowledge';

export const KNOWLEDGE_UNAVAILABLE_MESSAGE = '知识库服务暂不可用';
/** 与 ApiErrorCode.KNOWLEDGE_UNAVAILABLE 一致；客户端据此显示「服务未启动」而不是报错 */
export const KNOWLEDGE_UNAVAILABLE_CODE = 50303;
export const KNOWLEDGE_ENTRY_NOT_FOUND_MESSAGE = '知识库条目不存在';
/** 与 ApiErrorCode.KNOWLEDGE_ENTRY_EDITED 一致；客户端据此先确认再带 overwrite 重试 */
export const KNOWLEDGE_ENTRY_EDITED_CODE = 40906;
