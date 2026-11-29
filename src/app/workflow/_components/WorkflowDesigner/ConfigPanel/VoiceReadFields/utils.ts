import {
  SPEECH_MODELS,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import type { SpeechProviderId } from '@/app/api/voices/_shared/types';
import type { VoiceReadNodeData } from '@/app/api/workflow/_shared/types';

export type VoiceReadFormValues = {
  title: string;
  provider: SpeechProviderId;
  modelId: string;
  voiceId: string;
  userPrompt: string;
  rate: number;
  volume: number;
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
  };
}

/** 表单写回节点。模型只接受该供应商清单里的一项。 */
export function fromVoiceReadForm(
  values: VoiceReadFormValues,
  current: VoiceReadNodeData,
): VoiceReadNodeData {
  const models = SPEECH_MODELS[values.provider];
  const modelId = models.some((model) => model.id === values.modelId)
    ? values.modelId
    : (models[0]?.id ?? current.modelId);
  return {
    kind: 'voiceRead',
    title: values.title,
    provider: values.provider,
    modelId,
    voiceId: values.voiceId,
    userPrompt: values.userPrompt,
    rate: clamp(values.rate, SPEECH_RATE_MIN, SPEECH_RATE_MAX, current.rate),
    volume: clamp(Math.round(values.volume), SPEECH_VOLUME_MIN, SPEECH_VOLUME_MAX, current.volume),
  };
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
