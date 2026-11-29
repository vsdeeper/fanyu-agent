import { handleCreateVoice, handleListVoices } from '@/app/api/voices/_server/handle-voices';
import { voiceErrorResponse } from '@/app/api/voices/_server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export function GET(req: Request) {
  try {
    return handleListVoices(req);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    return await handleCreateVoice(req);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}
