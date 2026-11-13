import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const requestShortTitle = vi.hoisted(() => vi.fn());

vi.mock('@/lib/model/server/short-title', () => ({
  requestShortTitle,
  SHORT_TITLE_MAX_CJK_CHARS: 20,
  SHORT_TITLE_MAX_EN_WORDS: 8,
}));

import { generateChatTitle } from './generate-title';

const LONG = '请帮我写一篇关于「星澜」咖啡的品牌故事，要包含口味和门店氛围';

describe('generateChatTitle', () => {
  beforeEach(() => {
    requestShortTitle.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('规则标题已够用时不调用短标题', async () => {
    await expect(generateChatTitle('你好')).resolves.toBeUndefined();
    await expect(generateChatTitle('/brandkit')).resolves.toBeUndefined();
    expect(requestShortTitle).not.toHaveBeenCalled();
  });

  it('返回短标题接口清洗后的结果', async () => {
    requestShortTitle.mockResolvedValue('星澜咖啡品牌');
    await expect(generateChatTitle(LONG)).resolves.toBe('星澜咖啡品牌');
    expect(requestShortTitle).toHaveBeenCalledTimes(1);
    expect(requestShortTitle).toHaveBeenCalledWith(
      expect.objectContaining({
        instructions: expect.stringContaining('不得超过 20 个字'),
        prompt: expect.stringContaining('星澜'),
      }),
    );
    const arg = requestShortTitle.mock.calls[0]?.[0] as { instructions: string };
    expect(arg.instructions).toContain('不得超过 8 个单词');
  });

  it('复述原文或漏掉专名时再请求一次', async () => {
    requestShortTitle.mockResolvedValueOnce('请帮我写').mockResolvedValueOnce('星澜咖啡品牌');
    await expect(generateChatTitle(LONG)).resolves.toBe('星澜咖啡品牌');
    expect(requestShortTitle).toHaveBeenCalledTimes(2);
    const retry = requestShortTitle.mock.calls[1]?.[0] as { prompt: string };
    expect(retry.prompt).toContain('上一份标题没有概括');
  });

  it('两次都不合格时返回空', async () => {
    requestShortTitle.mockResolvedValueOnce('请帮我写').mockResolvedValueOnce('品牌故事介绍');
    await expect(generateChatTitle(LONG)).resolves.toBeUndefined();
  });

  it('短标题调用失败时返回空', async () => {
    requestShortTitle.mockRejectedValue(new Error('上游挂了'));
    await expect(generateChatTitle(LONG)).resolves.toBeUndefined();
  });

  it('送入模型的正文超过五百字时截断', async () => {
    requestShortTitle.mockResolvedValue('摘要标题');
    const source = `${'甲'.repeat(600)}尾部标记`;
    await expect(generateChatTitle(source)).resolves.toBe('摘要标题');
    const prompt = (requestShortTitle.mock.calls[0]?.[0] as { prompt: string }).prompt;
    expect(prompt).toContain('甲'.repeat(500));
    expect(prompt).not.toContain('甲'.repeat(501));
    expect(prompt).not.toContain('尾部标记');
  });
});
