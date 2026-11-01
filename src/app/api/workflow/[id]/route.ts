import {
  handleDeleteWorkflow,
  handleGetWorkflow,
  handleUpdateWorkflow,
} from '@/app/api/workflow/_server/handle-workflow';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_req: Request, context: RouteContext) {
  const { id } = await context.params;
  return handleGetWorkflow(id);
}

export async function PUT(req: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    return await handleUpdateWorkflow(id, req);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

export async function DELETE(_req: Request, context: RouteContext) {
  const { id } = await context.params;
  return handleDeleteWorkflow(id);
}
