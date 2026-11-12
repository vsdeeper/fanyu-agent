import 'server-only';

import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { KNOWLEDGE_ENTRY_NOT_FOUND_MESSAGE } from '../_shared/constants';
import {
  deleteEngineEntry,
  getEngineEntry,
  KnowledgeEngineError,
  updateEngineEntry,
} from './client';
import { isValidKnowledgeId, parseUpdateRequest } from './parse-request';
import { presentEntry } from './present';
import { knowledgeFailure } from './respond';

function notFound(): Response {
  return jsonFail(ApiErrorCode.KNOWLEDGE_ENTRY_NOT_FOUND, KNOWLEDGE_ENTRY_NOT_FOUND_MESSAGE, 404);
}

/** GET /api/knowledge/[id]：全文、附件和原会话是否还在。 */
export async function handleGetEntry(id: string): Promise<Response> {
  if (!isValidKnowledgeId(id)) return notFound();
  try {
    return jsonOk(await presentEntry(await getEngineEntry(id)));
  } catch (err) {
    return knowledgeFailure(err, 'get');
  }
}

/** PATCH /api/knowledge/[id]：修改标题和/或助手回答正文；改正文时引擎会重建检索片段。 */
export async function handleUpdateEntry(id: string, req: Request): Promise<Response> {
  if (!isValidKnowledgeId(id)) return notFound();
  let patch: { title?: string; content?: string };
  try {
    patch = parseUpdateRequest(await req.json());
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '标题和内容不能为空', 400);
  }
  try {
    return jsonOk(await presentEntry(await updateEngineEntry(id, patch)));
  } catch (err) {
    // PATCH 的 empty_entry 是没有附件时清空了正文，文案与添加时不同
    if (err instanceof KnowledgeEngineError && err.detail === 'empty_entry') {
      return jsonFail(ApiErrorCode.INVALID_PARAMS, '没有图片或文档时，内容不能为空', 400);
    }
    return knowledgeFailure(err, 'update');
  }
}

/** DELETE /api/knowledge/[id]：删除条目和它的附件。 */
export async function handleDeleteEntry(id: string): Promise<Response> {
  if (!isValidKnowledgeId(id)) return notFound();
  try {
    await deleteEngineEntry(id);
    return jsonOk(null);
  } catch (err) {
    return knowledgeFailure(err, 'delete');
  }
}
