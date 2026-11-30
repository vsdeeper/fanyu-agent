import type { SpeechVoice } from '@/app/api/voices/_shared/types';

let previewAudio: HTMLAudioElement | null = null;

/** 播放音色试听。同一时间只留一个播放器，新的试听会换掉上一段。 */
export async function playVoicePreview(
  voice: SpeechVoice,
  loadPreview: (voice: SpeechVoice) => Promise<string | null>,
): Promise<void> {
  try {
    const url = voice.previewUrl ?? (await loadPreview(voice));
    const audio = previewAudio ?? new Audio();
    previewAudio = audio;
    if (!url) return;
    audio.src = url;
    await audio.play();
  } catch {
    // 请求层已经提示；播放被浏览器拦住时不再另报
  }
}
