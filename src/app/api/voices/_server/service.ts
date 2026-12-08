import 'server-only';

import { voiceAudioUrl } from '@/app/api/voices/_shared/audio-url';
import {
  DEFAULT_SPEECH_AUDIO_FORMAT,
  DEFAULT_SPEECH_PITCH,
  DEFAULT_SPEECH_RATE,
  DEFAULT_SPEECH_SAMPLE_RATE,
  DEFAULT_SPEECH_VOLUME,
  PREVIEW_TEXT,
  SAMPLE_MAX_BYTES,
  SAMPLE_TOO_LARGE_MESSAGE,
  SPEECH_MODELS,
  SPEECH_UPSTREAM_MESSAGE,
  VOICE_NAME_CONFLICT_MESSAGE,
  VOICE_NAME_REQUIRED_MESSAGE,
  VOICE_NOT_FOUND_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import {
  semitonesToSpeechPitch,
  speechStyleInstruction,
} from '@/app/api/voices/_shared/speech-settings';
import {
  isSpeechProviderId,
  type SpeechAudioFormat,
  type SpeechProviderId,
  type SpeechSampleRate,
  type SpeechStyleId,
  type SpeechVoice,
  type SpeechVoiceWorkflow,
} from '@/app/api/voices/_shared/types';
import { nextVoiceName } from '@/app/api/voices/_shared/voice-name';
import { MISSING_CREDENTIAL_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { findCredential } from '@/lib/model/settings';
import type { ProviderCredential } from '@/lib/model/types';
import { boostWavBass } from './bass-boost';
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
import { voiceWorkflows } from './usage';

export class VoiceRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VoiceRequestError';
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
    pitch: number;
    instruction?: string;
    enableSsml?: boolean;
    format: SpeechAudioFormat;
    sampleRate: number;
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

function toVoice(row: SpeechVoiceRow, workflows: Map<string, SpeechVoiceWorkflow[]>): SpeechVoice {
  const provider = isSpeechProviderId(row.provider) ? row.provider : 'bailian';
  return {
    id: row.id,
    provider,
    modelId: row.modelId,
    name: row.name,
    voiceId: row.voiceId,
    previewUrl: row.previewAssetId ? voiceAudioUrl(row.previewAssetId) : null,
    createdAt: row.createdAt,
    workflows: workflows.get(row.voiceId) ?? [],
  };
}

function isUniqueError(err: unknown): boolean {
  return err instanceof Error && err.message.includes('UNIQUE');
}

function isVoiceIdConflict(err: unknown): boolean {
  return err instanceof Error && err.message.includes('speech_voices.voice_id');
}

/**
 * 列表。workflows 含已保存工作流。
 * currentWorkflowId 把当前画布还没保存的选择也算进这条工作流。
 */
export function listVoices(
  draftVoiceIds: readonly string[] = [],
  currentWorkflowId?: string,
): SpeechVoice[] {
  const workflows = voiceWorkflows(draftVoiceIds, currentWorkflowId);
  return listSpeechVoiceRows().map((row) => toVoice(row, workflows));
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
  return toVoice(stored, voiceWorkflows());
}

/** 只改全局名称。不请求供应商。 */
export function renameSpeechVoice(id: string, name: string): SpeechVoice {
  const row = getSpeechVoice(id);
  if (!row) throw new VoiceNotFoundError();
  const next = name.trim();
  if (!next) throw new VoiceRequestError(VOICE_NAME_REQUIRED_MESSAGE);
  if (next.length > 40) throw new VoiceRequestError('名称不能超过 40 个字');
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
  return toVoice(updated, voiceWorkflows());
}

/**
 * 先删供应商音色，成功再删本地记录和试听文件。
 */
export async function removeSpeechVoice(
  id: string,
  providerConfigs: readonly ProviderCredential[],
  gateway: SpeechGateway = defaultGateway,
): Promise<void> {
  const row = getSpeechVoice(id);
  if (!row) throw new VoiceNotFoundError();
  if (!isSpeechProviderId(row.provider)) throw new VoiceRequestError(SPEECH_UPSTREAM_MESSAGE);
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
    return toVoice(row, voiceWorkflows());
  }
  const credential = requireCredential(providerConfigs, row.provider);
  const bytes = await gateway.synthesize({
    provider: row.provider,
    credential,
    modelId: row.modelId,
    voiceId: row.voiceId,
    text: PREVIEW_TEXT,
    rate: DEFAULT_SPEECH_RATE,
    volume: DEFAULT_SPEECH_VOLUME,
    pitch: semitonesToSpeechPitch(DEFAULT_SPEECH_PITCH),
    format: DEFAULT_SPEECH_AUDIO_FORMAT,
    sampleRate: DEFAULT_SPEECH_SAMPLE_RATE,
  });
  const assetId = crypto.randomUUID();
  saveVoicePreview(assetId, bytes);
  updateSpeechVoicePreview(id, assetId);
  const updated = getSpeechVoice(id);
  if (!updated) throw new VoiceNotFoundError();
  return toVoice(updated, voiceWorkflows());
}

export type SpeechAuditionSettings = {
  providerConfigs: readonly ProviderCredential[];
  rate: number;
  volume: number;
  /** 半音。发出请求前再换成接口的 pitch。 */
  pitch: number;
  style: SpeechStyleId;
  bassBoost: boolean;
  sampleRate: SpeechSampleRate;
};

/**
 * 用当前朗读参数合成一句固定试听。
 * 不写入音色的 previewAssetId，避免改设置时换掉音色库里的默认试听。
 */
export async function auditionSpeechVoice(
  id: string,
  settings: SpeechAuditionSettings,
  gateway: SpeechGateway = defaultGateway,
): Promise<Uint8Array> {
  const row = getSpeechVoice(id);
  if (!row) throw new VoiceNotFoundError();
  if (!isSpeechProviderId(row.provider)) throw new VoiceRequestError(SPEECH_UPSTREAM_MESSAGE);
  const credential = requireCredential(settings.providerConfigs, row.provider);
  let bytes = await gateway.synthesize({
    provider: row.provider,
    credential,
    modelId: row.modelId,
    voiceId: row.voiceId,
    text: PREVIEW_TEXT,
    rate: settings.rate,
    volume: settings.volume,
    pitch: semitonesToSpeechPitch(settings.pitch),
    instruction: speechStyleInstruction(settings.style),
    format: 'wav',
    sampleRate: settings.sampleRate,
  });
  if (settings.bassBoost) bytes = boostWavBass(bytes);
  return bytes;
}

/** 按供应商音色 id 取记录，供朗读运行使用。 */
export function findSpeechVoiceByProviderId(voiceId: string): SpeechVoiceRow | null {
  return getSpeechVoiceByVoiceId(voiceId);
}
