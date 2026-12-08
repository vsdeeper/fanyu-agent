import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const synthesize = vi.hoisted(() => vi.fn(async () => new Uint8Array([1, 2, 3])));
const findSpeechVoiceByProviderId = vi.hoisted(() =>
  vi.fn(() => ({
    id: 'local-1',
    provider: 'bailian' as const,
    modelId: 'qwen-tts',
    name: '克隆',
    voiceId: 'clone-voice',
    previewPath: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  })),
);
const saveWorkflowAudio = vi.hoisted(() => vi.fn());
const boostWavBass = vi.hoisted(() => vi.fn((bytes: Uint8Array) => bytes));

vi.mock('@/app/api/voices/_server/providers/registry', () => ({
  getSpeechProvider: () => ({ synthesize }),
}));

vi.mock('@/app/api/voices/_server/service', () => ({
  findSpeechVoiceByProviderId,
}));

vi.mock('@/app/api/voices/_server/files', () => ({
  saveWorkflowAudio,
}));

vi.mock('@/app/api/voices/_server/bass-boost', () => ({
  boostWavBass,
}));

import { speechPauseToken } from '@/app/api/voices/_shared/speech-markup';
import { createWorkflowSpeechRunner } from './run-speech';

const CREDENTIALS = [
  { provider: 'bailian' as const, apiKey: 'k', baseUrl: 'https://example.test' },
];

function baseArgs(patch: { text?: string; style?: 'default' | 'gentle' } = {}) {
  return {
    nodeId: 'speech',
    provider: 'bailian' as const,
    modelId: 'qwen-tts',
    voiceId: 'clone-voice',
    text: patch.text ?? '你好',
    rate: 1,
    volume: 50,
    pitch: 0,
    style: patch.style ?? ('gentle' as const),
    bassBoost: false,
    format: 'mp3' as const,
    sampleRate: 24000 as const,
  };
}

beforeEach(() => {
  synthesize.mockClear();
  findSpeechVoiceByProviderId.mockClear();
  saveWorkflowAudio.mockClear();
  boostWavBass.mockClear();
  synthesize.mockResolvedValue(new Uint8Array([1, 2, 3]));
});

describe('createWorkflowSpeechRunner', () => {
  it('无标记时不开 SSML，并带风格 instruction', async () => {
    const run = createWorkflowSpeechRunner(CREDENTIALS);
    await run(baseArgs({ text: '纯文本', style: 'gentle' }));

    expect(synthesize).toHaveBeenCalledWith(
      expect.objectContaining({
        text: '纯文本',
        enableSsml: false,
        instruction: '用温柔的语气朗读',
        voiceId: 'clone-voice',
      }),
    );
    expect(saveWorkflowAudio).toHaveBeenCalled();
  });

  it('仅停顿时编译为 SSML 并打开 enableSsml', async () => {
    const run = createWorkflowSpeechRunner(CREDENTIALS);
    await run(baseArgs({ text: `前${speechPauseToken(500)}后`, style: 'gentle' }));

    expect(synthesize).toHaveBeenCalledWith(
      expect.objectContaining({
        text: '<speak>前<break time="500ms"/>后</speak>',
        enableSsml: true,
        instruction: '用温柔的语气朗读',
      }),
    );
  });
});
