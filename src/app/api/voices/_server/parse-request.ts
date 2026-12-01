import { z } from 'zod';
import {
  SPEECH_PITCH_MAX,
  SPEECH_PITCH_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_STYLE_IDS,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import { isSpeechSampleRate } from '@/app/api/voices/_shared/speech-settings';
import { SPEECH_PROVIDER_IDS } from '@/app/api/voices/_shared/types';

export const createVoiceSchema = z.object({
  provider: z.enum(SPEECH_PROVIDER_IDS),
  modelId: z.string().trim().min(1).max(200),
  audio: z.string().min(1),
  providerConfigs: z.unknown(),
});

export const renameVoiceSchema = z.object({
  name: z.string(),
});

export const deleteVoiceSchema = z.object({
  providerConfigs: z.unknown(),
});

export const previewVoiceSchema = z.object({
  providerConfigs: z.unknown(),
});

/** 按当前朗读参数试听。采样率只能是产品开放的那几档。 */
export const auditionVoiceSchema = z.object({
  providerConfigs: z.unknown(),
  rate: z.number().min(SPEECH_RATE_MIN).max(SPEECH_RATE_MAX),
  volume: z.number().int().min(SPEECH_VOLUME_MIN).max(SPEECH_VOLUME_MAX),
  pitch: z.number().int().min(SPEECH_PITCH_MIN).max(SPEECH_PITCH_MAX),
  style: z.enum(SPEECH_STYLE_IDS),
  bassBoost: z.boolean(),
  sampleRate: z.number().refine(isSpeechSampleRate),
});

/** 列表查询里的当前工作流。空着就只按已保存的图统计。 */
export function parseWorkflowQuery(raw: string | null): string | undefined {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed || trimmed.length > 80) return undefined;
  return trimmed;
}

/** 列表查询里的未保存音色。逗号分隔，空着就只看已保存的工作流。 */
export function parseDraftQuery(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 40);
}
