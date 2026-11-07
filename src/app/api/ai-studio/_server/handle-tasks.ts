import 'server-only';

import { AI_STUDIO_NOT_FOUND_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import { parseWorkflowName } from '@/app/api/workflow/_shared/parse-graph';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { getStudio } from './studios';
import { createTask, listTasks } from './tasks';

/** GET /api/ai-studio/[id]/tasks */
export function handleListTasks(studioId: string): Response {
  try {
    const studio = getStudio(studioId);
    if (!studio)
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    return jsonOk({
      studio: {
        id: studio.id,
        name: studio.name,
        workflowId: studio.workflowId,
        workflowName: studio.workflowName,
      },
      items: listTasks(studioId),
    });
  } catch (err) {
    console.error('[ai-studio] list tasks failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** POST /api/ai-studio/[id]/tasks：只收任务名。 */
export async function handleCreateTask(studioId: string, req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const parsed = parseWorkflowName((json as { name?: unknown }).name);
  if (!parsed.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400);
  try {
    const studio = getStudio(studioId);
    if (!studio)
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    const task = createTask(studioId, parsed.name);
    return jsonOk({
      id: task.id,
      name: task.name,
      status: task.status,
      updatedAt: task.updatedAt,
    });
  } catch (err) {
    console.error('[ai-studio] create task failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
