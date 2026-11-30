import type { SpeechVoice } from '@/app/api/voices/_shared/types';

let previewAudio: HTMLAudioElement | null = null;
let previewSerial = 0;
let activePreviewId: string | null = null;

/** 记下这次试听。同一条还在等时返回 null，调用方不要再开一轮。 */
export function beginVoicePreview(voiceId: string): number | null {
  if (activePreviewId === voiceId) return null;
  previewSerial += 1;
  activePreviewId = voiceId;
  return previewSerial;
}

/** 这次点击是否仍是最新一次。 */
export function isVoicePreviewCurrent(serial: number): boolean {
  return previewSerial === serial;
}

/** 这一轮仍是最新一次时清掉进行中标记。被后一次替换时返回 false。 */
export function finishVoicePreview(serial: number): boolean {
  if (previewSerial !== serial) return false;
  activePreviewId = null;
  return true;
}

/** 关闭弹窗时让还没播出来的试听失效。 */
export function cancelVoicePreview(): void {
  previewSerial += 1;
  activePreviewId = null;
}

/**
 * 播放音色试听。同一时间只留一个播放器，新的试听会换掉上一段。
 * 函数在试听地址拿到后就返回，不等待开播。isCurrent 用来丢掉已经过期的请求。
 */
export async function playVoicePreview(
  voice: SpeechVoice,
  loadPreview: (voice: SpeechVoice) => Promise<string | null>,
  isCurrent: () => boolean = () => true,
): Promise<void> {
  try {
    const url = voice.previewUrl ?? (await loadPreview(voice));
    if (!isCurrent() || !url) return;
    const audio = previewAudio ?? new Audio();
    previewAudio = audio;
    audio.src = url;
    void audio.play().catch(() => undefined);
  } catch {
    // 请求层已经提示；播放被浏览器拦住时不再另报
  }
}
