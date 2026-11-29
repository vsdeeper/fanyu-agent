import {
  VOICE_READ_AUDIO_FIELD,
  VOICE_READ_AUDIO_LABEL,
  VOICE_READ_VOICE_FIELD,
  VOICE_READ_VOICE_LABEL,
} from '@/app/api/workflow/_shared/constants';

const OUTPUT_FIELD_LABELS: Record<string, string> = {
  [VOICE_READ_AUDIO_FIELD]: VOICE_READ_AUDIO_LABEL,
  [VOICE_READ_VOICE_FIELD]: VOICE_READ_VOICE_LABEL,
};

/** 运行结果里的字段名。朗读的 url、voiceId 显示成音频、音色。 */
export function outputFieldLabel(key: string): string {
  return OUTPUT_FIELD_LABELS[key] ?? key;
}
