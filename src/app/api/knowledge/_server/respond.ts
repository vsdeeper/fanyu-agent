import 'server-only';

import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';
import {
  KNOWLEDGE_ENTRY_NOT_FOUND_MESSAGE,
  KNOWLEDGE_MAX_ASSETS,
  KNOWLEDGE_UNAVAILABLE_MESSAGE,
} from '../_shared/constants';
import {
  KnowledgeEngineError,
  KnowledgeEngineUnavailableError,
  KnowledgeEntryNotFoundError,
} from './client';

/** 引擎 400 的错误标识对应的用户提示；没列出的按参数无效处理 */
const BAD_REQUEST_MESSAGES: Record<string, string> = {
  too_many_assets: `图片太多，最多添加 ${KNOWLEDGE_MAX_ASSETS} 个附件`,
  empty_entry: '这条消息没有可收藏的内容',
};

/** 把引擎调用的异常转成统一信封；原始错误只打日志。 */
export function knowledgeFailure(err: unknown, scope: string): Response {
  if (err instanceof KnowledgeEntryNotFoundError) {
    return jsonFail(ApiErrorCode.KNOWLEDGE_ENTRY_NOT_FOUND, KNOWLEDGE_ENTRY_NOT_FOUND_MESSAGE, 404);
  }
  if (err instanceof KnowledgeEngineUnavailableError) {
    console.warn(`[knowledge] ${scope}: engine unavailable`);
    return jsonFail(ApiErrorCode.KNOWLEDGE_UNAVAILABLE, KNOWLEDGE_UNAVAILABLE_MESSAGE, 503);
  }
  if (err instanceof KnowledgeEngineError) {
    if (err.status === 409 && err.detail === 'entry_edited') {
      return jsonFail(ApiErrorCode.KNOWLEDGE_ENTRY_EDITED, '知识库中的这条内容已修改过', 409);
    }
    if (err.status === 413) {
      return jsonFail(ApiErrorCode.INVALID_PARAMS, '图片或文档太大，无法添加到知识库', 413);
    }
    if (err.status === 400) {
      console.warn(`[knowledge] ${scope}: engine rejected request`, err.message);
      return jsonFail(
        ApiErrorCode.INVALID_PARAMS,
        BAD_REQUEST_MESSAGES[err.detail] ?? '参数无效',
        400,
      );
    }
    // 引擎请求体校验不过，多半是引擎还在跑旧代码、与 Next.js 侧字段不一致，按参数问题返回而不是报服务不可用
    if (err.status === 422) {
      console.warn(`[knowledge] ${scope}: engine rejected payload`, err.message);
      return jsonFail(ApiErrorCode.INVALID_PARAMS, '参数无效，请重启知识库服务后重试', 400);
    }
  }
  console.error(`[knowledge] ${scope} failed`, err);
  return jsonFail(ApiErrorCode.INTERNAL_ERROR, KNOWLEDGE_UNAVAILABLE_MESSAGE, 502);
}
