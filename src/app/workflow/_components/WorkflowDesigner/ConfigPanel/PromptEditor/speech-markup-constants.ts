import { SPEECH_PAUSE_PRESETS_MS } from '@/app/api/voices/_shared/speech-markup';

export const INSERT_PAUSE_PLACEHOLDER = '插入停顿';

/** 停顿下拉：展示秒数，值为毫秒。 */
export const PAUSE_OPTIONS = SPEECH_PAUSE_PRESETS_MS.map((ms) => ({
  value: ms,
  label: ms >= 1000 ? `${ms / 1000} 秒` : `${ms} 毫秒`,
}));
