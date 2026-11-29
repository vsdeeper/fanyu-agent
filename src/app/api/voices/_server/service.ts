import 'server-only';

import { voiceAudioUrl } from '@/app/api/voices/_shared/audio-url';
import {
  PREVIEW_TEXT,
  SAMPLE_MAX_BYTES,
  SAMPLE_TOO_LARGE_MESSAGE,
  SPEECH_MODELS,
  SPEECH_UPSTREAM_MESSAGE,
  VOICE_IN_USE_MESSAGE,
  VOICE_NAME_CONFLICT_MESSAGE,
  VOICE_NAME_REQUIRED_MESSAGE,
  VOICE_NOT_FOUND_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import {
  isSpeechProviderId,
  type SpeechProviderId,
  type SpeechVoice,
} from '@/app/api/voices/_shared/types';
import { nextVoiceName } from '@/app/api/voices/_shared/voice-name';
import { MISSING_CREDENTIAL_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { findCredential } from '@/lib/model/settings';
import type { ProviderCredential } from '@/lib/model/types';
import { readVoicePreview, removeVoicePreview, saveVoicePreview } from './files';
import { getSpeechProvider } from './providers/registry';
import type { SpeechCredential, SpeechProvider } from './providers/types';
import { inspectSample, VoiceSampleError } from './sample';
import {
  deleteSpeechVoiceRow,
  getSpeechVoice,
  getSpeechVoiceByVoiceId,
  insertSpeechVoice,
  listSpeechVoiceNames,
  listSpeechVoiceRows,
  updateSpeechVoiceName,
  updateSpeechVoicePreview,
  type SpeechVoiceRow,
} from './store';
import { usedVoiceIds } from './usage';

export class VoiceRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VoiceRequestError';
  }
}

export class VoiceInUseError extends Error {
  constructor() {
    super(VOICE_IN_USE_MESSAGE);
    this.name = 'VoiceInUseError';
  }
}

export class VoiceNameConflictError extends Error {
  constructor() {
    super(VOICE_NAME_CONFLICT_MESSAGE);
    this.name = 'VoiceNameConflictError';
  }
}

export class VoiceNotFoundError extends Error {
  constructor() {
    super(VOICE_NOT_FOUND_MESSAGE);
    this.name = 'VoiceNotFoundError';
  }
}

export type SpeechGateway = {
  createVoice(args: {
    provider: SpeechProviderId;
    credential: SpeechCredential;
    modelId: string;
    audio: string;
  }): Promise<string>;
  deleteVoice(args: {
    provider: SpeechProviderId;
    credential: SpeechCredential;
    voiceId: string;
  }): Promise<void>;
  synthesize(args: {
    provider: SpeechProviderId;
    credential: SpeechCredential;
    modelId: string;
    voiceId: string;
    text: string;
    rate: number;
    volume: number;
  }): Promise<Uint8Array>;
};

const defaultGateway: SpeechGateway = {
  async createVoice(args) {
    return providerOf(args.provider).createVoice(args);
  },
  async deleteVoice(args) {
    return providerOf(args.provider).deleteVoice(args);
  },
  async synthesize(args) {
    return providerOf(args.provider).synthesize(args);
  },
};

function providerOf(id: SpeechProviderId): SpeechProvider {
  return getSpeechProvider(id);
}

function requireCredential(
  configs: readonly ProviderCredential[],
  provider: SpeechProviderId,
): SpeechCredential {
  const found = findCredential(configs, provider);
  if (!found) throw new VoiceRequestError(MISSING_CREDENTIAL_MESSAGE);
  return { apiKey: found.apiKey, baseUrl: found.baseUrl };
}

function assertModel(provider: SpeechProviderId, modelId: string): void {
  const known = SPEECH_MODELS[provider].some((model) => model.id === modelId);
  if (!known) throw new VoiceRequestError('模型不在该供应商的清单里');
}

function toVoice(row: SpeechVoiceRow, used: Set<string>): SpeechVoice {
  const provider = isSpeechProviderId(row.provider) ? row.provider : 'bailian';
  return {
    id: row.id,
    provider,
    modelId: row.modelId,
    name: row.name,
    voiceId: row.voiceId,
    previewUrl: row.previewAssetId ? voiceAudioUrl(row.previewAssetId) : null,
    createdAt: row.createdAt,
    used: used.has(row.voiceId),
  };
}

function isUniqueError(err: unknown): boolean {
  return err instanceof Error && err.message.includes('UNIQUE');
}

function isVoiceIdConflict(err: unknown): boolean {
  return err instanceof Error && err.message.includes('speech_voices.voice_id');
}

/** 列表。used 含已保存工作流，也可并入当前画布还没保存的音色。 */
export function listVoices(draftVoiceIds: readonly string[] = []): SpeechVoice[] {
  const used = usedVoiceIds(draftVoiceIds);
  return listSpeechVoiceRows().map((row) => toVoice(row, used));
}

/**
 * 复刻成功后再写入音色表，并分配下一个「音色N」。
 * 不接收客户端起的名字。
 */
export async function createSpeechVoice(
  input: {
    provider: SpeechProviderId;
    modelId: string;
    audio: string;
    providerConfigs: readonly ProviderCredential[];
  },
  gateway: SpeechGateway = defaultGateway,
): Promise<SpeechVoice> {
  assertModel(input.provider, input.modelId);
  if (input.audio.length > SAMPLE_MAX_BYTES * 2) {
    throw new VoiceSampleError(SAMPLE_TOO_LARGE_MESSAGE);
  }
  inspectSample(input.audio);
  const credential = requireCredential(input.providerConfigs, input.provider);
  const voiceId = await gateway.createVoice({
    provider: input.provider,
    credential,
    modelId: input.modelId,
    audio: input.audio,
  });

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const taken = new Set(listSpeechVoiceNames(input.provider));
  let stored: SpeechVoiceRow | null = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const name = nextVoiceName([...taken]);
    try {
      insertSpeechVoice({
        id,
        provider: input.provider,
        modelId: input.modelId,
        name,
        voiceId,
        createdAt,
      });
      stored = getSpeechVoice(id);
      break;
    } catch (err) {
      if (isVoiceIdConflict(err)) break;
      if (!isUniqueError(err)) throw err;
      taken.add(name);
    }
  }
  if (!stored) {
    await gateway
      .deleteVoice({ provider: input.provider, credential, voiceId })
      .catch((err: unknown) => console.error('[voices] 回滚复刻失败', err));
    throw new Error(SPEECH_UPSTREAM_MESSAGE);
  }
  return toVoice(stored, usedVoiceIds());
}

/** 只改全局名称。使用中的音色直接拒绝，也不会请求供应商。 */
export function renameSpeechVoice(
  id: string,
  name: string,
  draftVoiceIds: readonly string[] = [],
): SpeechVoice {
  const row = getSpeechVoice(id);
  if (!row) throw new VoiceNotFoundError();
  const next = name.trim();
  if (!next) throw new VoiceRequestError(VOICE_NAME_REQUIRED_MESSAGE);
  if (next.length > 40) throw new VoiceRequestError('名称不能超过 40 个字');
  const used = usedVoiceIds(draftVoiceIds);
  if (used.has(row.voiceId)) throw new VoiceInUseError();
  if (next !== row.name) {
    try {
      updateSpeechVoiceName(id, next);
    } catch (err) {
      if (isUniqueError(err)) throw new VoiceNameConflictError();
      throw err;
    }
  }
  const updated = getSpeechVoice(id);
  if (!updated) throw new VoiceNotFoundError();
  return toVoice(updated, used);
}

/**
 * 未使用时先删供应商音色，成功再删本地记录和试听文件。
 * 使用中不调用供应商。
 */
export async function removeSpeechVoice(
  id: string,
  providerConfigs: readonly ProviderCredential[],
  draftVoiceIds: readonly string[] = [],
  gateway: SpeechGateway = defaultGateway,
): Promise<void> {
  const row = getSpeechVoice(id);
  if (!row) throw new VoiceNotFoundError();
  if (!isSpeechProviderId(row.provider)) throw new VoiceRequestError(SPEECH_UPSTREAM_MESSAGE);
  if (usedVoiceIds(draftVoiceIds).has(row.voiceId)) throw new VoiceInUseError();
  const credential = requireCredential(providerConfigs, row.provider);
  await gateway.deleteVoice({ provider: row.provider, credential, voiceId: row.voiceId });
  deleteSpeechVoiceRow(id);
  if (row.previewAssetId) removeVoicePreview(row.previewAssetId);
}

/**
 * 第一次试听才合成并落盘，之后直接返回已有文件地址。
 */
export async function previewSpeechVoice(
  id: string,
  providerConfigs: readonly ProviderCredential[],
  gateway: SpeechGateway = defaultGateway,
): Promise<SpeechVoice> {
  const row = getSpeechVoice(id);
  if (!row) throw new VoiceNotFoundError();
  if (!isSpeechProviderId(row.provider)) throw new VoiceRequestError(SPEECH_UPSTREAM_MESSAGE);
  if (row.previewAssetId && readVoicePreview(row.previewAssetId)) {
    return toVoice(row, usedVoiceIds());
  }
  const credential = requireCredential(providerConfigs, row.provider);
  const bytes = await gateway.synthesize({
    provider: row.provider,
    credential,
    modelId: row.modelId,
    voiceId: row.voiceId,
    text: PREVIEW_TEXT,
    rate: 1,
    volume: 50,
  });
  const assetId = crypto.randomUUID();
  saveVoicePreview(assetId, bytes);
  updateSpeechVoicePreview(id, assetId);
  const updated = getSpeechVoice(id);
  if (!updated) throw new VoiceNotFoundError();
  return toVoice(updated, usedVoiceIds());
}

/** 按供应商音色 id 取记录，供朗读运行使用。 */
export function findSpeechVoiceByProviderId(voiceId: string): SpeechVoiceRow | null {
  return getSpeechVoiceByVoiceId(voiceId);
}
