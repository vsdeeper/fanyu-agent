import type { KnowledgeSourceKind } from '@/app/api/knowledge/_shared/types';

export const KNOWLEDGE_TITLE = '知识库';

export const SEARCH_PLACEHOLDER = '搜索收藏的答案、图片描述和文档';

export const UNAVAILABLE_TITLE = '知识库服务未启动';
export const UNAVAILABLE_DESCRIPTION = '在项目根目录运行 pnpm dev:knowledge 启动后刷新页面';

export const EMPTY_LIST_DESCRIPTION = '还没有收藏。在对话里点助手消息下方的书本图标即可添加';
export const EMPTY_SEARCH_DESCRIPTION = '没有找到相关内容';

export const DELETE_TITLE = '删除知识库条目';
export const DELETE_DESCRIPTION = '图片和文档副本会一起删除，原对话不受影响';

export const SOURCE_KIND_LABEL: Record<KnowledgeSourceKind, string> = {
  content: '正文',
  image: '图片',
  document: '文档',
};
