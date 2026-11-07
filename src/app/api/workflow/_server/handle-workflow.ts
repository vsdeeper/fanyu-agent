import 'server-only';

import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import {
  SERVICE_UNAVAILABLE_MESSAGE,
  WORKFLOW_NAME_CONFLICT_MESSAGE,
  WORKFLOW_BOUND_MESSAGE,
  WORKFLOW_NOT_FOUND_MESSAGE,
} from '../_shared/constants';
import { parseWorkflowGraph, parseWorkflowName } from '../_shared/parse-graph';
import type { WorkflowGraph } from '../_shared/types';
import {
  deleteWorkflow,
  getWorkflow,
  updateWorkflow,
  WorkflowNameConflictError,
  WorkflowNotFoundError,
} from './store';
import { WorkflowBoundError } from '@/app/api/ai-studio/_server/bindings';
import { presentWorkflowDetail } from './present';

/** GET /api/workflow/[id] */
export function handleGetWorkflow(id: string): Response {
  try {
    const detail = getWorkflow(id);
    if (!detail) return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, WORKFLOW_NOT_FOUND_MESSAGE, 404);
    return jsonOk(presentWorkflowDetail(detail));
  } catch (err) {
    console.error('[workflow] get failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** PUT /api/workflow/[id]：更新名称或图。 */
export async function handleUpdateWorkflow(id: string, req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }

  const body = json as { name?: unknown; graph?: unknown };
  const patch: { name?: string; graph?: WorkflowGraph } = {};

  if ('name' in body) {
    const parsed = parseWorkflowName(body.name);
    if (!parsed.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400);
    patch.name = parsed.name;
  }
  if ('graph' in body) {
    const parsed = parseWorkflowGraph(body.graph);
    if (!parsed.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400);
    patch.graph = parsed.graph;
  }
  if (patch.name === undefined && patch.graph === undefined) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }

  try {
    return jsonOk(presentWorkflowDetail(updateWorkflow(id, patch)));
  } catch (err) {
    if (err instanceof WorkflowNotFoundError) {
      return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, WORKFLOW_NOT_FOUND_MESSAGE, 404);
    }
    if (err instanceof WorkflowNameConflictError) {
      return jsonFail(ApiErrorCode.WORKFLOW_NAME_CONFLICT, WORKFLOW_NAME_CONFLICT_MESSAGE, 409);
    }
    if (err instanceof WorkflowBoundError) {
      return jsonFail(ApiErrorCode.WORKFLOW_BOUND, WORKFLOW_BOUND_MESSAGE, 409);
    }
    console.error('[workflow] update failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** DELETE /api/workflow/[id] */
export function handleDeleteWorkflow(id: string): Response {
  try {
    deleteWorkflow(id);
    return jsonOk(null);
  } catch (err) {
    if (err instanceof WorkflowNotFoundError) {
      return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, WORKFLOW_NOT_FOUND_MESSAGE, 404);
    }
    if (err instanceof WorkflowBoundError) {
      return jsonFail(ApiErrorCode.WORKFLOW_BOUND, WORKFLOW_BOUND_MESSAGE, 409);
    }
    console.error('[workflow] delete failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
