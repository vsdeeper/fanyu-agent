import { handleResumeTaskRun } from '@/app/api/ai-studio/_server/handle-task-run';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;

type RouteContext = { params: Promise<{ id: string; taskId: string }> };

export async function POST(req: Request, context: RouteContext) {
  try {
    const { id, taskId } = await context.params;
    return await handleResumeTaskRun(id, taskId, req);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
