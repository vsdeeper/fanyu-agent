import { handleDeleteVoice, handleRenameVoice } from '@/app/api/voices/_server/handle-voice';
import { voiceErrorResponse } from '@/app/api/voices/_server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    return await handleRenameVoice(req, id);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    return await handleDeleteVoice(req, id);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}
