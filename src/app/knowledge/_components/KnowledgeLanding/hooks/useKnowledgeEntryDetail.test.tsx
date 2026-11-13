import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('client-only', () => ({}));

const apiGet = vi.hoisted(() => vi.fn());

vi.mock('@/lib/client/api-client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
}));

import type { KnowledgeEntry } from '@/app/api/knowledge/_shared/types';
import { useKnowledgeEntryDetail } from './useKnowledgeEntryDetail';

const entry = {
  id: 'e1',
  title: '风扇',
  question: '',
  excerpt: '看风量',
  content: '正文',
  chatId: 'c1',
  messageId: 'm1',
  imageCount: 0,
  documentCount: 0,
  sources: [],
  assets: [],
  chatExists: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
} satisfies KnowledgeEntry;

beforeEach(() => {
  apiGet.mockReset();
});

describe('useKnowledgeEntryDetail', () => {
  it('没有 id 时不请求', async () => {
    const { result } = renderHook(() => useKnowledgeEntryDetail(null));
    expect(result.current.loading).toBe(false);
    expect(result.current.entry).toBeNull();
    expect(apiGet).not.toHaveBeenCalled();
  });

  it('读到条目后可替换；失败则条目为空', async () => {
    apiGet.mockResolvedValueOnce(entry);
    const { result, rerender } = renderHook(
      ({ id, version }: { id: string | null; version: number }) =>
        useKnowledgeEntryDetail(id, version),
      { initialProps: { id: 'e1', version: 0 } },
    );
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.entry?.title).toBe('风扇'));

    const next = { ...entry, title: '新标题', content: '新正文' };
    act(() => result.current.replace(next));
    expect(result.current.entry?.title).toBe('新标题');

    apiGet.mockRejectedValueOnce(new Error('missing'));
    rerender({ id: 'e2', version: 0 });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.entry).toBeNull();
    expect(apiGet).toHaveBeenCalledWith('/api/knowledge/e2');
  });
});
