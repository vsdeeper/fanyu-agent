import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('./client', async () => {
  const actual = await vi.importActual<typeof import('./client')>('./client');
  return {
    ...actual,
    searchEngine: vi.fn(),
  };
});

import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { KNOWLEDGE_SEARCH_TOP_K } from '../_shared/constants';
import type { KnowledgeSearchHit } from '../_shared/types';
import { searchEngine } from './client';
import { handleSearch } from './handle-search';

const HIT: KnowledgeSearchHit = {
  entry: {
    id: 'e1',
    title: '宋代商业',
    question: '宋代经济',
    excerpt: '商业繁荣',
    chatId: 'c1',
    messageId: 'm1',
    imageCount: 0,
    documentCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  snippet: '商业繁荣',
  sourceKind: 'content',
  assetId: null,
  score: 0.8,
};

function searchRequest(body: unknown): Request {
  return new Request('http://local.test/api/knowledge/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.mocked(searchEngine).mockReset();
  vi.mocked(searchEngine).mockResolvedValue([HIT]);
});

describe('handleSearch', () => {
  it('合法查询走成功信封', async () => {
    const data = await expectOk<{ hits: KnowledgeSearchHit[] }>(
      await handleSearch(searchRequest({ query: '  宋代经济  ' })),
    );

    expect(data).toEqual({ hits: [HIT] });
    expect(searchEngine).toHaveBeenCalledWith('宋代经济', KNOWLEDGE_SEARCH_TOP_K);
  });

  it('缺参数时失败且不请求引擎', async () => {
    for (const body of [{}, { query: '   ' }, { query: '宋代', topK: 0 }]) {
      expect(await expectFail(await handleSearch(searchRequest(body)), 40001, 400)).toBe(
        '请输入检索词',
      );
    }
    expect(searchEngine).not.toHaveBeenCalled();
  });
});
