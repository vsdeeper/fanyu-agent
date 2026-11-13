import 'server-only';

import { runWithChatSettings } from '@/app/api/chat/_server/request-settings';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { createEngineEntry, listEngineEntries } from './client';
import {
  extractMessageForKnowledge,
  KnowledgeEmptyMessageError,
  KnowledgeSourceNotFoundError,
} from './extract-message';
import { generateKnowledgeTitle } from './generate-title';
import { parseCreateRequest, parseListQuery } from './parse-request';
import { presentEntry } from './present';
import { knowledgeFailure } from './respond';

/** GET /api/knowledge：分页列表，按更新时间倒序。 */
export async function handleListEntries(req: Request): Promise<Response> {
  let query: ReturnType<typeof parseListQuery>;
  try {
    query = parseListQuery(new URL(req.url).searchParams);
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '分页参数无效', 400);
  }
  try {
    return jsonOk(await listEngineEntries(query.page, query.pageSize));
  } catch (err) {
    return knowledgeFailure(err, 'list');
  }
}

/**
 * POST /api/knowledge：把会话里的一条助手消息连同图片、文档存进知识库；重复添加为更新。
 * 条目在知识库里改过且未带 overwrite 时返回 40906，由客户端确认后重试。
 * 带了模型配置时用模型概括答案作标题，失败则保留规则标题。
 */
export async function handleCreateEntry(req: Request): Promise<Response> {
  let body: ReturnType<typeof parseCreateRequest>;
  try {
    body = parseCreateRequest(await req.json());
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '缺少会话或消息', 400);
  }

  let input: Awaited<ReturnType<typeof extractMessageForKnowledge>>;
  try {
    input = await extractMessageForKnowledge(body.chatId, body.messageId);
  } catch (err) {
    if (err instanceof KnowledgeSourceNotFoundError) {
      return jsonFail(ApiErrorCode.INVALID_PARAMS, err.message, 400);
    }
    if (err instanceof KnowledgeEmptyMessageError) {
      return jsonFail(ApiErrorCode.INVALID_PARAMS, '这条消息没有可收藏的内容', 400);
    }
    console.error('[knowledge] extract failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, '读取消息失败，请稍后重试', 500);
  }

  const settings = body.settings;
  if (settings) {
    const llmTitle = await runWithChatSettings(settings, () =>
      generateKnowledgeTitle(input.question, input.content),
    );
    if (llmTitle) input = { ...input, title: llmTitle };
  }

  try {
    const { entry, created } = await createEngineEntry({ ...input, overwrite: body.overwrite });
    return jsonOk({ entry: await presentEntry(entry), created });
  } catch (err) {
    return knowledgeFailure(err, 'create');
  }
}
