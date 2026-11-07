import { handleStopTaskRun } from '@/app/api/ai-studio/_server/handle-task-run';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string; taskId: string }> };

export async function POST(_req: Request, context: RouteContext) {
  const { id, taskId } = await context.params;
  return handleStopTaskRun(id, taskId);
}
