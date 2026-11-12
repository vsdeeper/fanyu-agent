/** 片段命中位置：正文、图片描述、文档 */
export type KnowledgeSourceKind = 'content' | 'image' | 'document';

export type KnowledgeAssetKind = 'image' | 'document';

/** 联网搜索的来源链接 */
export type KnowledgeSource = {
  url: string;
  title: string;
};

/** 条目附件：生成的图片或 DESIGN.md 的副本 */
export type KnowledgeAsset = {
  id: string;
  kind: KnowledgeAssetKind;
  fileName: string;
  mediaType: string;
  byteSize: number;
  /** 图片为生图提示词，文档为空 */
  description: string;
  /** 经 /api/knowledge 转发的访问地址 */
  url: string;
};

/** 列表与检索结果里的条目摘要 */
export type KnowledgeEntrySummary = {
  id: string;
  title: string;
  question: string;
  excerpt: string;
  chatId: string;
  messageId: string;
  imageCount: number;
  documentCount: number;
  createdAt: string;
  updatedAt: string;
};

/** 条目详情 */
export type KnowledgeEntry = KnowledgeEntrySummary & {
  content: string;
  sources: KnowledgeSource[];
  assets: KnowledgeAsset[];
  /** 原会话是否还在；删除后「查看原对话」置灰 */
  chatExists: boolean;
};

export type KnowledgeEntryList = {
  items: KnowledgeEntrySummary[];
  total: number;
};

export type KnowledgeSearchHit = {
  entry: KnowledgeEntrySummary;
  snippet: string;
  sourceKind: KnowledgeSourceKind;
  assetId: string | null;
  score: number;
};

export type AddToKnowledgeResult = {
  entry: KnowledgeEntry;
  /** false 表示这条消息之前已添加过，本次是更新 */
  created: boolean;
};
