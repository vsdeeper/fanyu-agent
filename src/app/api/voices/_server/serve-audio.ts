import 'server-only';

import { readVoicePreview, readWorkflowAudio, isAudioAssetId, type StoredAudio } from './files';

function audioResponse(audio: StoredAudio | null): Response {
  if (!audio) return new Response('Not Found', { status: 404 });
  return new Response(Buffer.from(audio.bytes), {
    status: 200,
    headers: {
      'Content-Type': audio.contentType,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}

/** 按 id 读音色试听。 */
export function serveVoiceAudio(assetId: string): Response {
  if (!isAudioAssetId(assetId)) return new Response('Not Found', { status: 404 });
  return audioResponse(readVoicePreview(assetId));
}

/** 按 id 读某次朗读生成的音频。 */
export function serveWorkflowAudio(assetId: string): Response {
  if (!isAudioAssetId(assetId)) return new Response('Not Found', { status: 404 });
  return audioResponse(readWorkflowAudio(assetId));
}
