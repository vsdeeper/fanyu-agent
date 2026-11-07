import { handleCreateStudio, handleListStudios } from '@/app/api/ai-studio/_server/handle-studios';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return handleListStudios();
}

export async function POST(req: Request) {
  try {
    return await handleCreateStudio(req);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
