import { z } from 'zod';
import { SPEECH_PROVIDER_IDS } from '@/app/api/voices/_shared/types';

const draftSchema = z.array(z.string().max(200)).max(40).optional();

export const createVoiceSchema = z.object({
  provider: z.enum(SPEECH_PROVIDER_IDS),
  modelId: z.string().trim().min(1).max(200),
  audio: z.string().min(1),
  providerConfigs: z.unknown(),
});

export const renameVoiceSchema = z.object({
  name: z.string(),
  draftVoiceIds: draftSchema,
});

export const deleteVoiceSchema = z.object({
  providerConfigs: z.unknown(),
  draftVoiceIds: draftSchema,
});

export const previewVoiceSchema = z.object({
  providerConfigs: z.unknown(),
});

/** 列表查询里的未保存音色。逗号分隔，空着就只看已保存的工作流。 */
export function parseDraftQuery(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 40);
}
