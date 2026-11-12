import { KNOWLEDGE_API_PATH } from './constants';

/** 单个条目的接口地址：读取、修改、删除 */
export function buildKnowledgeEntryUrl(entryId: string): string {
  return `${KNOWLEDGE_API_PATH}/${encodeURIComponent(entryId)}`;
}

/** 条目附件的访问地址 */
export function buildKnowledgeAssetUrl(entryId: string, assetId: string): string {
  return `${KNOWLEDGE_API_PATH}/${encodeURIComponent(entryId)}/assets/${encodeURIComponent(assetId)}`;
}
