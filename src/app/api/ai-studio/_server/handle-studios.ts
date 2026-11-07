import 'server-only';

import {
  AI_STUDIO_NOT_FOUND_MESSAGE,
  AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
} from '@/app/api/ai-studio/_shared/constants';
import { parseWorkflowName } from '@/app/api/workflow/_shared/parse-graph';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import {
  AiStudioNotFoundError,
  AiStudioWorkflowMissingError,
  createStudio,
  listStudios,
} from './studios';

/** GET /api/ai-studio */
export function handleListStudios(): Response {
  try {
    return jsonOk({ items: listStudios() });
  } catch (err) {
    console.error('[ai-studio] list failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** POST /api/ai-studio：名称和要绑定的工作流。 */
export async function handleCreateStudio(req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const body = json as { name?: unknown; workflowId?: unknown };
  const parsed = parseWorkflowName(body.name);
  if (!parsed.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400);
  if (typeof body.workflowId !== 'string' || !body.workflowId.trim()) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请选择工作流', 400);
  }
  try {
    return jsonOk(createStudio(parsed.name, body.workflowId.trim()));
  } catch (err) {
    if (err instanceof AiStudioWorkflowMissingError) {
      return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, AI_STUDIO_WORKFLOW_MISSING_MESSAGE, 404);
    }
    if (err instanceof AiStudioNotFoundError) {
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    }
    console.error('[ai-studio] create failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
