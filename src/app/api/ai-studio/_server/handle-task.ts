import 'server-only';

import {
  AI_STUDIO_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_RUNNING_MESSAGE,
  AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
} from '@/app/api/ai-studio/_shared/constants';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { getWorkflow } from '@/app/api/workflow/_server/store';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { abortTaskRun } from './live';
import { getStudio } from './studios';
import { deleteTask, getTask, stopTaskRun, updateTaskInputs } from './tasks';
import { toTaskDetail } from './view';

function readInputs(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const inputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') return null;
    inputs[key] = value;
  }
  return inputs;
}

/** GET /api/ai-studio/[id]/tasks/[taskId] */
export function handleGetTask(studioId: string, taskId: string): Response {
  try {
    const studio = getStudio(studioId);
    if (!studio)
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    const task = getTask(taskId);
    if (!task || task.studioId !== studioId) {
      return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
    }
    const workflow = getWorkflow(studio.workflowId);
    if (!workflow) {
      return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, AI_STUDIO_WORKFLOW_MISSING_MESSAGE, 404);
    }
    return jsonOk(toTaskDetail(task, workflow.graph));
  } catch (err) {
    console.error('[ai-studio] get task failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** PATCH：保存使用页上的输入草稿。运行中不改。 */
export async function handlePatchTask(
  studioId: string,
  taskId: string,
  req: Request,
): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json) || !('inputs' in json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const inputs = readInputs((json as { inputs: unknown }).inputs);
  if (!inputs) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  try {
    const studio = getStudio(studioId);
    if (!studio)
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    const task = getTask(taskId);
    if (!task || task.studioId !== studioId) {
      return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
    }
    if (task.status === 'running') {
      return jsonFail(ApiErrorCode.AI_STUDIO_TASK_RUNNING, AI_STUDIO_TASK_RUNNING_MESSAGE, 409);
    }
    if (!updateTaskInputs(taskId, inputs)) {
      return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
    }
    return jsonOk({ id: taskId });
  } catch (err) {
    console.error('[ai-studio] patch task failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** DELETE：正在跑的先停掉再删。 */
export function handleDeleteTask(studioId: string, taskId: string): Response {
  try {
    const studio = getStudio(studioId);
    if (!studio)
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    const task = getTask(taskId);
    if (!task || task.studioId !== studioId) {
      return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
    }
    stopTaskRun(taskId);
    abortTaskRun(taskId);
    if (!deleteTask(taskId)) {
      return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
    }
    return jsonOk(null);
  } catch (err) {
    console.error('[ai-studio] delete task failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
