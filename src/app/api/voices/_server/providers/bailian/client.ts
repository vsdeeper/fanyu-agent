import 'server-only';

import {
  SPEECH_RATE_LIMIT_MESSAGE,
  SPEECH_UPSTREAM_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import {
  BAILIAN_ENROLL_MODEL,
  BAILIAN_ENROLL_PATH,
  BAILIAN_POLL_ATTEMPTS,
  BAILIAN_POLL_INTERVAL_MS,
  BAILIAN_SYNTH_PATH,
} from './constants';
import type { SpeechCredential, SpeechProvider } from '../types';

type FetchLike = typeof fetch;

type BailianOptions = {
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
};

const PREFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** 百炼 prefix 最多 10 位，只能是字母数字，不当显示名。 */
function voicePrefix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => PREFIX_ALPHABET[byte % PREFIX_ALPHABET.length]).join('');
}

/** 凭据里的地址只取域名。路径由本适配器接上。 */
export function bailianOrigin(baseUrl: string): string {
  return new URL(baseUrl.trim()).origin;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function readString(record: Record<string, unknown> | null, key: string): string {
  const value = record?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

async function postJson(
  fetchImpl: FetchLike,
  url: string,
  credential: SpeechCredential,
  body: unknown,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${credential.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    console.error('[bailian speech]', response.status, text.slice(0, 500));
    throw new Error(response.status === 429 ? SPEECH_RATE_LIMIT_MESSAGE : SPEECH_UPSTREAM_MESSAGE);
  }
  return json;
}

async function enroll(
  fetchImpl: FetchLike,
  credential: SpeechCredential,
  modelId: string,
  audio: string,
): Promise<string> {
  const origin = bailianOrigin(credential.baseUrl);
  const created = await postJson(fetchImpl, `${origin}${BAILIAN_ENROLL_PATH}`, credential, {
    model: BAILIAN_ENROLL_MODEL,
    input: {
      action: 'create_voice',
      target_model: modelId,
      prefix: voicePrefix(),
      url: audio,
      language_hints: ['zh'],
    },
  });
  const voiceId = readString(asRecord(asRecord(created)?.output), 'voice_id');
  if (!voiceId) throw new Error(SPEECH_UPSTREAM_MESSAGE);
  return voiceId;
}

/**
 * 复刻提交后音色还在部署。等到 OK 再把 id 交回去，否则合成会用一个还不能读的音色。
 */
async function waitUntilReady(
  fetchImpl: FetchLike,
  credential: SpeechCredential,
  voiceId: string,
  sleep: (ms: number) => Promise<void>,
  maxAttempts: number,
): Promise<void> {
  const origin = bailianOrigin(credential.baseUrl);
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const queried = await postJson(fetchImpl, `${origin}${BAILIAN_ENROLL_PATH}`, credential, {
      model: BAILIAN_ENROLL_MODEL,
      input: { action: 'query_voice', voice_id: voiceId },
    });
    const status = readString(asRecord(asRecord(queried)?.output), 'status');
    if (status === 'OK') return;
    if (status && status !== 'DEPLOYING') throw new Error(SPEECH_UPSTREAM_MESSAGE);
    await sleep(BAILIAN_POLL_INTERVAL_MS);
  }
  throw new Error(SPEECH_UPSTREAM_MESSAGE);
}

async function downloadAudio(fetchImpl: FetchLike, url: string): Promise<Uint8Array> {
  const response = await fetchImpl(url);
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || type.includes('json') || type.startsWith('text/')) {
    throw new Error(SPEECH_UPSTREAM_MESSAGE);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error(SPEECH_UPSTREAM_MESSAGE);
  return bytes;
}

/** 阿里百炼的复刻、删除和非流式合成。 */
export function createBailianSpeech(options: BailianOptions = {}): SpeechProvider {
  const fetchImpl = options.fetch ?? fetch;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const maxAttempts = options.maxAttempts ?? BAILIAN_POLL_ATTEMPTS;

  return {
    id: 'bailian',
    async createVoice({ credential, modelId, audio }) {
      const voiceId = await enroll(fetchImpl, credential, modelId, audio);
      await waitUntilReady(fetchImpl, credential, voiceId, sleep, maxAttempts);
      return voiceId;
    },
    async deleteVoice({ credential, voiceId }) {
      const origin = bailianOrigin(credential.baseUrl);
      await postJson(fetchImpl, `${origin}${BAILIAN_ENROLL_PATH}`, credential, {
        model: BAILIAN_ENROLL_MODEL,
        input: { action: 'delete_voice', voice_id: voiceId },
      });
    },
    async synthesize({
      credential,
      modelId,
      voiceId,
      text,
      rate,
      volume,
      pitch,
      instruction,
      enableSsml,
      format,
      sampleRate,
    }) {
      const origin = bailianOrigin(credential.baseUrl);
      // 官方 HTTP 文档：format / rate / enable_ssml 等都在 input 里，不在 parameters。
      const input: Record<string, unknown> = {
        text,
        voice: voiceId,
        format,
        sample_rate: sampleRate,
        rate,
        volume,
        pitch,
      };
      if (instruction) input.instruction = instruction;
      if (enableSsml) input.enable_ssml = true;
      const synthesized = await postJson(fetchImpl, `${origin}${BAILIAN_SYNTH_PATH}`, credential, {
        model: modelId,
        input,
      });
      const audio = asRecord(asRecord(asRecord(synthesized)?.output)?.audio);
      const url = readString(audio, 'url');
      if (!url) throw new Error(SPEECH_UPSTREAM_MESSAGE);
      return downloadAudio(fetchImpl, url);
    },
  };
}

export const bailianSpeech = createBailianSpeech();
