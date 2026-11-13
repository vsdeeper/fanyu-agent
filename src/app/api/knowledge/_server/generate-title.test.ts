import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/model/server/short-title', async () => {
  const actual = await vi.importActual<typeof import('@/lib/model/server/short-title')>(
    '@/lib/model/server/short-title',
  );
  return {
    ...actual,
    requestShortTitle: vi.fn(),
  };
});

import { requestShortTitle } from '@/lib/model/server/short-title';
import { generateKnowledgeTitle } from './generate-title';

describe('generateKnowledgeTitle', () => {
  beforeEach(() => {
    vi.mocked(requestShortTitle).mockReset();
  });

  it('把清洗后的标题交回去', async () => {
    vi.mocked(requestShortTitle).mockResolvedValue('宋代商业概览');

    await expect(generateKnowledgeTitle('宋代经济怎么样', '宋代商业很繁荣')).resolves.toBe(
      '宋代商业概览',
    );

    expect(requestShortTitle).toHaveBeenCalledTimes(1);
    const args = vi.mocked(requestShortTitle).mock.calls[0]?.[0];
    expect(args?.instructions).toContain('只输出标题');
    expect(args?.prompt).toContain('宋代商业很繁荣');
    expect(args?.prompt).toContain('宋代经济怎么样');
  });

  it('清洗结果为空时交回空标题', async () => {
    vi.mocked(requestShortTitle).mockResolvedValue(undefined);

    await expect(generateKnowledgeTitle('用户提问', '助手回答')).resolves.toBeUndefined();
  });

  it('回答为空时不调用模型', async () => {
    await expect(generateKnowledgeTitle('还有问题吗', '   ')).resolves.toBeUndefined();
    expect(requestShortTitle).not.toHaveBeenCalled();
  });
});
