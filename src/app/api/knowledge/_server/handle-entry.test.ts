import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/app/api/chats/_server/store', () => ({
  chatExists: vi.fn(async () => false),
}));

vi.mock('./client', async () => {
  const actual = await vi.importActual<typeof import('./client')>('./client');
  return {
    ...actual,
    getEngineEntry: vi.fn(),
  };
});

import { expectFail } from '../../../../../test/helpers/api';
import { getEngineEntry, KnowledgeEntryNotFoundError } from './client';
import { handleGetEntry } from './handle-entry';

beforeEach(() => {
  vi.mocked(getEngineEntry).mockReset();
});

describe('handleGetEntry', () => {
  it('条目不存在时返回 40407', async () => {
    vi.mocked(getEngineEntry).mockRejectedValue(new KnowledgeEntryNotFoundError());

    const res = await handleGetEntry('abc123');

    expect(await expectFail(res, 40407, 404)).toBe('知识库条目不存在');
    expect(getEngineEntry).toHaveBeenCalledWith('abc123');
  });

  it('.. 或绝对路径按不存在处理，且不请求引擎', async () => {
    const ids = ['../secret', 'C:\\secret\\file', '/tmp/secret'];
    for (const id of ids) {
      expect(await expectFail(await handleGetEntry(id), 40407, 404)).toBe('知识库条目不存在');
    }
    expect(getEngineEntry).not.toHaveBeenCalled();
  });
});
