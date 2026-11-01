import {
  handleCreateWorkflow,
  handleListWorkflows,
} from '@/app/api/workflow/_server/handle-workflows';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(req: Request) {
  return handleListWorkflows(req);
}

export async function POST(req: Request) {
  try {
    return await handleCreateWorkflow(req);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
