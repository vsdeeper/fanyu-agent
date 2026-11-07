import 'server-only';

import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import {
  GRAPH_NAME_TOO_LONG_MESSAGE,
  SERVICE_UNAVAILABLE_MESSAGE,
  WORKFLOW_NAME_CONFLICT_MESSAGE,
  WORKFLOW_NAME_MAX,
} from '../_shared/constants';
import { parseWorkflowName } from '../_shared/parse-graph';
import { createWorkflow, listWorkflows, WorkflowNameConflictError } from './store';
import { presentWorkflowDetail, presentWorkflowList } from './present';

/** 从查询串读取名称关键字。空串视为不筛选；超长返回失败原因。 */
export function parseWorkflowListName(
  url: string,
): { ok: true; name?: string } | { ok: false; message: string } {
  const name = new URL(url).searchParams.get('name')?.trim() ?? '';
  if (!name) return { ok: true };
  if (name.length > WORKFLOW_NAME_MAX) return { ok: false, message: GRAPH_NAME_TOO_LONG_MESSAGE };
  return { ok: true, name };
}

/** GET /api/workflow：工作流列表，可用 name 按名称筛选。 */
export function handleListWorkflows(req: Request): Response {
  const parsed = parseWorkflowListName(req.url);
  if (!parsed.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400);
  try {
    return jsonOk({ items: presentWorkflowList(listWorkflows(parsed.name)) });
  } catch (err) {
    console.error('[workflow] list failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** POST /api/workflow：新建。名称可省略，由存储层补默认名。 */
export async function handleCreateWorkflow(req: Request): Promise<Response> {
  let json: unknown = {};
  const text = await req.text();
  if (text.trim()) {
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
    }
  }

  let name: string | undefined;
  if (json && typeof json === 'object' && !Array.isArray(json) && 'name' in json) {
    const parsed = parseWorkflowName((json as { name: unknown }).name);
    if (!parsed.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400);
    name = parsed.name;
  }

  try {
    return jsonOk(presentWorkflowDetail(createWorkflow(name)));
  } catch (err) {
    if (err instanceof WorkflowNameConflictError) {
      return jsonFail(ApiErrorCode.WORKFLOW_NAME_CONFLICT, WORKFLOW_NAME_CONFLICT_MESSAGE, 409);
    }
    console.error('[workflow] create failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
