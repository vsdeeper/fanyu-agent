import { serveVoiceAudio } from '@/app/api/voices/_server/serve-audio';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, context: { params: Promise<{ assetId: string }> }) {
  try {
    const { assetId } = await context.params;
    return serveVoiceAudio(assetId);
  } catch (err) {
    console.error('[GET /api/voices/audio]', err);
    return new Response('Not Found', { status: 404 });
  }
}
