import {
  handleDeleteTask,
  handleGetTask,
  handlePatchTask,
} from '@/app/api/ai-studio/_server/handle-task';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string; taskId: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const { id, taskId } = await context.params;
  return handleGetTask(id, taskId);
}

export async function PATCH(req: Request, context: RouteContext) {
  try {
    const { id, taskId } = await context.params;
    return await handlePatchTask(id, taskId, req);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  const { id, taskId } = await context.params;
  return handleDeleteTask(id, taskId);
}
