import {
  SPEECH_MODELS,
  SPEECH_PITCH_MAX,
  SPEECH_PITCH_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_RATE_STEP,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import {
  isSpeechAudioFormat,
  isSpeechSampleRate,
  isSpeechStyleId,
} from '@/app/api/voices/_shared/speech-settings';
import type {
  SpeechAudioFormat,
  SpeechProviderId,
  SpeechSampleRate,
  SpeechStyleId,
} from '@/app/api/voices/_shared/types';
import type { VoiceReadNodeData } from '@/app/api/workflow/_shared/types';

export type VoiceReadFormValues = {
  title: string;
  provider: SpeechProviderId;
  modelId: string;
  voiceId: string;
  userPrompt: string;
  rate: number;
  volume: number;
  pitch: number;
  style: SpeechStyleId;
  bassBoost: boolean;
  format: SpeechAudioFormat;
  sampleRate: SpeechSampleRate;
};

/** 节点数据收成表单值。 */
export function toVoiceReadForm(data: VoiceReadNodeData): VoiceReadFormValues {
  return {
    title: data.title,
    provider: data.provider,
    modelId: data.modelId,
    voiceId: data.voiceId,
    userPrompt: data.userPrompt,
    rate: data.rate,
    volume: data.volume,
    pitch: data.pitch,
    style: data.style,
    bassBoost: data.bassBoost,
    format: data.format,
    sampleRate: data.sampleRate,
  };
}

/** 表单写回节点。模型只接受该供应商清单里的一项。输出不是 WAV 时关掉增强低音。 */
export function fromVoiceReadForm(
  values: VoiceReadFormValues,
  current: VoiceReadNodeData,
): VoiceReadNodeData {
  const models = SPEECH_MODELS[values.provider];
  const modelId = models.some((model) => model.id === values.modelId)
    ? values.modelId
    : (models[0]?.id ?? current.modelId);
  const format = isSpeechAudioFormat(values.format) ? values.format : current.format;
  return {
    kind: 'voiceRead',
    title: values.title,
    provider: values.provider,
    modelId,
    voiceId: values.voiceId,
    userPrompt: values.userPrompt,
    rate: roundSpeechRate(clamp(values.rate, SPEECH_RATE_MIN, SPEECH_RATE_MAX, current.rate)),
    volume: clamp(Math.round(values.volume), SPEECH_VOLUME_MIN, SPEECH_VOLUME_MAX, current.volume),
    pitch: clamp(Math.round(values.pitch), SPEECH_PITCH_MIN, SPEECH_PITCH_MAX, current.pitch),
    style: isSpeechStyleId(values.style) ? values.style : current.style,
    format,
    sampleRate: isSpeechSampleRate(values.sampleRate) ? values.sampleRate : current.sampleRate,
    bassBoost: format === 'wav' && (values.bassBoost ?? current.bassBoost),
  };
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** 语速滑块步长是 0.01。写回时收成两位小数，去掉拖动留下的浮点尾巴。 */
function roundSpeechRate(value: number): number {
  return Number((Math.round(value / SPEECH_RATE_STEP) * SPEECH_RATE_STEP).toFixed(2));
}
