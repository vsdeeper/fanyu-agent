import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const generateText = vi.hoisted(() => vi.fn());
const getChatProvider = vi.hoisted(() => vi.fn());
const getModelId = vi.hoisted(() => vi.fn());
const getTitleReasoningEffort = vi.hoisted(() => vi.fn());
const getChatProviderRuntimeFor = vi.hoisted(() => vi.fn());

vi.mock('ai', () => ({
  generateText,
}));
vi.mock('@/lib/model/server/providers/config', () => ({
  getChatProvider,
  getModelId,
  getTitleReasoningEffort,
}));
vi.mock('@/lib/model/server/providers/resolve', () => ({
  getChatProviderRuntimeFor,
}));

import { requestShortTitle, sanitizeTitle } from './short-title';

describe('sanitizeTitle', () => {
  it('中文超过二十字时在标点处断开', () => {
    const raw = `甲乙丙丁，${'戊'.repeat(30)}`;
    expect(sanitizeTitle(raw)).toBe('甲乙丙丁');
  });

  it('标点太靠前时按二十字截断', () => {
    const raw = `甲乙，${'戊'.repeat(30)}`;
    expect(sanitizeTitle(raw)).toBe(`甲乙，${'戊'.repeat(17)}`);
  });

  it('中文不超过二十字时保留全文', () => {
    expect(sanitizeTitle('春日市集开幕')).toBe('春日市集开幕');
  });

  it('英文超过八个词时截断', () => {
    expect(sanitizeTitle('one  two   three four five six seven eight nine ten')).toBe(
      'one two three four five six seven eight',
    );
  });

  it('英文不超过八个词时保留全文', () => {
    expect(sanitizeTitle('one two three four five six seven eight')).toBe(
      'one two three four five six seven eight',
    );
  });

  it('去掉标题前缀和两端引号', () => {
    expect(sanitizeTitle('「标题：春季穿搭。」')).toBe('春季穿搭');
    expect(sanitizeTitle('"Title: Hello world"')).toBe('Hello world');
  });

  it('空串、空白和去掉前缀后没有正文时返回 undefined', () => {
    expect(sanitizeTitle('')).toBeUndefined();
    expect(sanitizeTitle('   ')).toBeUndefined();
    expect(sanitizeTitle('标题：')).toBeUndefined();
    expect(sanitizeTitle('「」')).toBeUndefined();
  });
});

describe('requestShortTitle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getChatProvider.mockReturnValue('deepseek');
    getModelId.mockReturnValue('deepseek-mini');
    getTitleReasoningEffort.mockReturnValue('none');
    getChatProviderRuntimeFor.mockReturnValue({
      getClient: () => ({
        chat: (modelId: string) => ({ modelId }),
      }),
    });
  });

  it('用 generateText 的正文并清洗成短标题', async () => {
    generateText.mockResolvedValue({ text: '「标题：春季穿搭。」' });

    await expect(requestShortTitle({ instructions: '指令', prompt: '用户第一句' })).resolves.toBe(
      '春季穿搭',
    );

    expect(getModelId).toHaveBeenCalledWith('deepseek', 'mini');
    expect(getTitleReasoningEffort).toHaveBeenCalledWith('deepseek');
    expect(generateText).toHaveBeenCalledWith({
      model: { modelId: 'deepseek-mini' },
      instructions: '指令',
      prompt: '用户第一句',
      temperature: 0,
      maxOutputTokens: 512,
      providerOptions: {
        openai: { reasoningEffort: 'none' },
      },
    });
  });

  it('模型输出为空时返回 undefined', async () => {
    generateText.mockResolvedValue({ text: '  \n  ' });
    await expect(
      requestShortTitle({ instructions: '指令', prompt: '空' }),
    ).resolves.toBeUndefined();
  });
});
