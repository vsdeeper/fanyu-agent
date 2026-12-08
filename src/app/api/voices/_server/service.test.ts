import type BetterSqlite3 from 'better-sqlite3';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const holders = vi.hoisted(() => ({
  sqlite: null as unknown,
  db: null as unknown,
  dir: '',
}));

vi.mock('@/lib/db/client', async () => {
  const { createMemoryDb } = await import('../../../../../test/helpers/memory-db');
  if (!holders.sqlite) {
    const memory = createMemoryDb();
    holders.sqlite = memory.sqlite;
    holders.db = memory.db;
    holders.dir = mkdtempSync(join(tmpdir(), 'fanyu-voices-'));
  }
  return {
    getDb: () => holders.db,
    getDataDir: () => holders.dir,
  };
});

import { encodePcmWav } from '@/app/workflow/_components/WorkflowDesigner/ConfigPanel/VoiceReadFields/wav';
import { BAILIAN_SPEECH_MODEL_ID, PREVIEW_TEXT } from '@/app/api/voices/_shared/constants';
import { MISSING_CREDENTIAL_MESSAGE } from '@/app/api/workflow/_shared/constants';
import type { ProviderCredential } from '@/lib/model/types';
import {
  auditionSpeechVoice,
  createSpeechVoice,
  listVoices,
  previewSpeechVoice,
  removeSpeechVoice,
  renameSpeechVoice,
  VoiceNameConflictError,
  VoiceRequestError,
  type SpeechGateway,
} from './service';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

const configs: ProviderCredential[] = [
  { provider: 'bailian', apiKey: 'key', baseUrl: 'https://example.com' },
];

function sample(): string {
  const wav = encodePcmWav(new Float32Array(16000), 16000);
  return `data:audio/wav;base64,${Buffer.from(wav).toString('base64')}`;
}

function gateway(): SpeechGateway & {
  create: number;
  delete: number;
  synth: number;
  last: Parameters<SpeechGateway['synthesize']>[0] | null;
  wav: Uint8Array;
} {
  const calls = {
    create: 0,
    delete: 0,
    synth: 0,
    last: null as Parameters<SpeechGateway['synthesize']>[0] | null,
  };
  const wav = encodePcmWav(new Float32Array(160).fill(0.2), 16000);
  return {
    get create() {
      return calls.create;
    },
    get delete() {
      return calls.delete;
    },
    get synth() {
      return calls.synth;
    },
    get last() {
      return calls.last;
    },
    wav,
    createVoice: async () => {
      calls.create += 1;
      return `voice-${calls.create}`;
    },
    deleteVoice: async () => {
      calls.delete += 1;
    },
    synthesize: async (args) => {
      calls.synth += 1;
      calls.last = args;
      return wav;
    },
  };
}

function saveWorkflow(id: string, name: string, voiceIds: readonly string[]): void {
  sqlite()
    .prepare(
      `INSERT INTO workflows (id, name, graph, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      name,
      JSON.stringify({
        nodes: voiceIds.map((voiceId) => ({ data: { kind: 'voiceRead', voiceId } })),
      }),
      '2020-01-01T00:00:00.000Z',
      '2020-01-01T00:00:00.000Z',
    );
}

describe('speech voices', () => {
  beforeEach(() => {
    sqlite().exec('DELETE FROM speech_voices; DELETE FROM workflows;');
  });

  it('新建依次得到音色1、音色2，改名不请求供应商', async () => {
    const speech = gateway();
    const first = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    const second = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    expect(first.name).toBe('音色1');
    expect(second.name).toBe('音色2');
    expect(speech.create).toBe(2);
    expect(speech.delete).toBe(0);

    const renamed = renameSpeechVoice(first.id, '旁白');
    expect(renamed.name).toBe('旁白');
    expect(speech.delete).toBe(0);
    expect(speech.create).toBe(2);
  });

  it('空名称和重名都拒绝', async () => {
    const speech = gateway();
    const created = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    expect(() => renameSpeechVoice(created.id, '  ')).toThrow(VoiceRequestError);
    expect(() => renameSpeechVoice(created.id, '音色1')).not.toThrow();
    const other = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    expect(() => renameSpeechVoice(other.id, '音色1')).toThrow(VoiceNameConflictError);
  });

  it('被工作流引用时仍可改名和删除，列表带上工作流名称', async () => {
    const speech = gateway();
    const created = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    saveWorkflow('wf-a', '声音克隆', [created.voiceId, created.voiceId]);
    saveWorkflow('wf-b', '另一条', [created.voiceId]);
    expect(listVoices().find((voice) => voice.id === created.id)?.workflows).toEqual([
      { id: 'wf-a', name: '声音克隆' },
      { id: 'wf-b', name: '另一条' },
    ]);
    expect(renameSpeechVoice(created.id, '新名字').name).toBe('新名字');
    await removeSpeechVoice(created.id, configs, speech);
    expect(speech.delete).toBe(1);
    expect(listVoices()).toEqual([]);
  });

  it('当前画布选中但未保存时，算进当前工作流', async () => {
    const speech = gateway();
    const created = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    saveWorkflow('wf-current', '声音克隆', []);
    expect(listVoices([created.voiceId], 'wf-current')[0]?.workflows).toEqual([
      { id: 'wf-current', name: '声音克隆' },
    ]);
    saveWorkflow('wf-saved', '已保存', [created.voiceId]);
    expect(listVoices([created.voiceId], 'wf-saved')[0]?.workflows).toEqual([
      { id: 'wf-saved', name: '已保存' },
    ]);
  });

  it('未使用可以删除，并会请求供应商', async () => {
    const speech = gateway();
    const created = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    await removeSpeechVoice(created.id, configs, speech);
    expect(speech.delete).toBe(1);
    expect(listVoices()).toEqual([]);
  });

  it('按当前参数合成试听，不写入音色库试听', async () => {
    const speech = gateway();
    const created = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    const plain = await auditionSpeechVoice(
      created.id,
      {
        providerConfigs: configs,
        rate: 1.2,
        volume: 80,
        pitch: 12,
        style: 'gentle',
        bassBoost: false,
        sampleRate: 16000,
      },
      speech,
    );
    const boosted = await auditionSpeechVoice(
      created.id,
      {
        providerConfigs: configs,
        rate: 1.2,
        volume: 80,
        pitch: 12,
        style: 'gentle',
        bassBoost: true,
        sampleRate: 16000,
      },
      speech,
    );
    expect(speech.synth).toBe(2);
    expect(speech.last).toMatchObject({
      text: PREVIEW_TEXT,
      voiceId: 'voice-1',
      rate: 1.2,
      volume: 80,
      pitch: 2,
      instruction: '用温柔的语气朗读',
      format: 'wav',
      sampleRate: 16000,
    });
    expect(Array.from(plain)).toEqual(Array.from(speech.wav));
    expect(Array.from(boosted)).not.toEqual(Array.from(speech.wav));
    expect(listVoices().find((voice) => voice.id === created.id)?.previewUrl).toBeNull();
  });

  it('试听第一次才合成，第二次直接用本地文件', async () => {
    const speech = gateway();
    const created = await createSpeechVoice(
      {
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        audio: sample(),
        providerConfigs: configs,
      },
      speech,
    );
    const first = await previewSpeechVoice(created.id, configs, speech);
    const second = await previewSpeechVoice(created.id, configs, speech);
    expect(speech.synth).toBe(1);
    expect(first.previewUrl).toBe(second.previewUrl);
    expect(first.previewUrl).toMatch(/^\/api\/voices\/audio\//);
  });

  it('没有密钥时拒绝复刻', async () => {
    const speech = gateway();
    await expect(
      createSpeechVoice(
        {
          provider: 'bailian',
          modelId: BAILIAN_SPEECH_MODEL_ID,
          audio: sample(),
          providerConfigs: [],
        },
        speech,
      ),
    ).rejects.toThrow(MISSING_CREDENTIAL_MESSAGE);
    expect(speech.create).toBe(0);
  });
});
