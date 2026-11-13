import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UIMessage } from 'ai';

vi.mock('server-only', () => ({}));

const generateText = vi.hoisted(() => vi.fn());
const chat = vi.hoisted(() => vi.fn((id: string) => ({ id })));
const getChatProviderRuntimeFor = vi.hoisted(() =>
  vi.fn(() => ({
    getClient: () => ({ chat }),
  })),
);

vi.mock('ai', () => ({ generateText }));
vi.mock('@/lib/model/server/providers/resolve', () => ({
  getChatProviderRuntimeFor,
}));

import type { ModelRuntimeSettings } from '@/lib/model/types';
import { runWithModelSettings } from '@/lib/model/server/request-settings';

import { selectModel } from './select-model';

const SETTINGS: ModelRuntimeSettings = {
  providerConfigs: [{ provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' }],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'pro-id', modelLite: 'lite-id', modelMini: 'mini-id' },
  generateImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-flare-vip', size: '2K' },
  editImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-sunburst-vip', size: '2K' },
};

function user(text: string, id = 'u1'): UIMessage {
  return { id, role: 'user', parts: [{ type: 'text', text }] };
}

function select(messages: UIMessage[], provider: 'deepseek' | 'ark' = 'deepseek') {
  return runWithModelSettings(SETTINGS, () => selectModel(messages, provider));
}

describe('selectModel', () => {
  beforeEach(() => {
    generateText.mockReset();
    chat.mockClear();
    getChatProviderRuntimeFor.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('空文本使用设置里的 lite', async () => {
    const result = await select([{ id: 'u1', role: 'user', parts: [] }]);
    expect(result).toEqual({ modelId: 'lite-id', tier: 'lite' });
    expect(generateText).not.toHaveBeenCalled();
  });

  it('极短且无代码符号的消息使用 mini', async () => {
    const result = await select([user('你好')]);
    expect(result).toEqual({ modelId: 'mini-id', tier: 'mini' });
    expect(generateText).not.toHaveBeenCalled();
    expect(getChatProviderRuntimeFor).not.toHaveBeenCalled();
  });

  it('极长消息使用 pro', async () => {
    const result = await select([user('长'.repeat(200))]);
    expect(result).toEqual({ modelId: 'pro-id', tier: 'pro' });
    expect(generateText).not.toHaveBeenCalled();
  });

  it('短消息里有代码符号时改走分类，并按设置取对应档', async () => {
    generateText.mockResolvedValue({ text: '{"tier":"simple"}' });
    const result = await select([user('a=1')], 'ark');
    expect(result).toEqual({ modelId: 'mini-id', tier: 'mini' });
    expect(getChatProviderRuntimeFor).toHaveBeenCalledWith('ark');
    expect(chat).toHaveBeenCalledWith('mini-id');
    expect(generateText).toHaveBeenCalledWith(
      expect.objectContaining({
        model: { id: 'mini-id' },
        instructions: expect.stringContaining('tier'),
      }),
    );
    expect(generateText.mock.calls[0]?.[0]).not.toHaveProperty('system');
  });

  it('分类为 pro 时使用设置里的 pro', async () => {
    generateText.mockResolvedValue({ text: '说明\n{"tier":"pro"}\n完毕' });
    const result = await select([user('问'.repeat(25))]);
    expect(result).toEqual({ modelId: 'pro-id', tier: 'pro' });
  });

  it('分类为 simple 且超过二十字时使用 lite', async () => {
    generateText.mockResolvedValue({ text: '```json\n{"tier":"simple"}\n```' });
    const result = await select([user('问'.repeat(25))]);
    expect(result).toEqual({ modelId: 'lite-id', tier: 'lite' });
  });

  it('分类失败或无法解析时回退 lite', async () => {
    generateText.mockResolvedValueOnce({ text: '不是 JSON' });
    await expect(select([user('问'.repeat(25))])).resolves.toEqual({
      modelId: 'lite-id',
      tier: 'lite',
    });

    generateText.mockRejectedValueOnce(new Error('上游挂了'));
    await expect(select([user('问'.repeat(25))])).resolves.toEqual({
      modelId: 'lite-id',
      tier: 'lite',
    });
  });

  it('多轮短追问不再降到 mini', async () => {
    const messages = ['u1', 'u2', 'u3', 'u4'].map((id) => user('嗯', id));
    const result = await select(messages);
    expect(result).toEqual({ modelId: 'lite-id', tier: 'lite' });
    expect(generateText).not.toHaveBeenCalled();
  });

  it('没有运行配置时抛出缺少模型配置', async () => {
    await expect(selectModel([user('你好')])).rejects.toThrow(/缺少模型运行配置/);
  });
});
