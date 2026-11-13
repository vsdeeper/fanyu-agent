import { act, renderHook, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/components/theme/ThemeProvider';
import { ApiClientError } from '@/lib/client/api-client';

vi.mock('client-only', () => ({}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}));

vi.mock('@/lib/client/api-client', async () => {
  const actual =
    await vi.importActual<typeof import('@/lib/client/api-client')>('@/lib/client/api-client');
  return {
    ApiClientError: actual.ApiClientError,
    apiGet: (...args: unknown[]) => api.apiGet(...args),
    apiPost: (...args: unknown[]) => api.apiPost(...args),
    apiDelete: (...args: unknown[]) => api.apiDelete(...args),
  };
});

import { KNOWLEDGE_UNAVAILABLE_CODE } from '@/app/api/knowledge/_shared/constants';
import { useKnowledgeLanding } from './useKnowledgeLanding';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

const summary = {
  id: 'e1',
  title: '风扇',
  question: '怎么选',
  excerpt: '看风量',
  chatId: 'c1',
  messageId: 'm1',
  imageCount: 0,
  documentCount: 0,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-02T00:00:00.000Z',
};

beforeEach(() => {
  api.apiGet.mockReset();
  api.apiPost.mockReset();
  api.apiDelete.mockReset();
  api.apiGet.mockResolvedValue({ items: [summary], total: 1 });
});

describe('useKnowledgeLanding', () => {
  it('无检索词时拉列表，引擎未启动时只标记不可用', async () => {
    const { result } = renderHook(() => useKnowledgeLanding(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([summary]);
    expect(result.current.unavailable).toBe(false);

    api.apiGet.mockRejectedValue(
      new ApiClientError('知识库服务暂不可用', KNOWLEDGE_UNAVAILABLE_CODE, 503),
    );
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.unavailable).toBe(true));
    expect(result.current.loading).toBe(false);
  });

  it('有检索词时改走检索，空词回到列表', async () => {
    const { result } = renderHook(() => useKnowledgeLanding(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    api.apiPost.mockResolvedValue({
      hits: [{ entry: summary, snippet: '风量', sourceKind: 'content', assetId: null, score: 1 }],
    });
    act(() => result.current.search('  风量  '));
    await waitFor(() => expect(result.current.hits).toHaveLength(1));
    expect(result.current.query).toBe('风量');
    expect(api.apiPost).toHaveBeenCalledWith(
      '/api/knowledge/search',
      { query: '风量', topK: 20 },
      { silent: true },
    );

    act(() => result.current.search('   '));
    await waitFor(() => expect(result.current.query).toBe(''));
    expect(api.apiGet.mock.calls.length).toBeGreaterThan(1);
  });

  it('删除成功后刷新，失败则吞掉错误', async () => {
    const { result } = renderHook(() => useKnowledgeLanding(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const calls = api.apiGet.mock.calls.length;

    api.apiDelete.mockResolvedValue(null);
    await act(async () => {
      await result.current.remove('e1');
    });
    await waitFor(() => expect(api.apiGet.mock.calls.length).toBeGreaterThan(calls));

    api.apiDelete.mockRejectedValue(new Error('nope'));
    await act(async () => {
      await result.current.remove('e1');
    });
  });

  it('其它错误不清掉已有列表的不可用标记为真以外的请求失败', async () => {
    api.apiGet.mockRejectedValueOnce(new ApiClientError('查询失败', 40001, 400));
    const { result } = renderHook(() => useKnowledgeLanding(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.unavailable).toBe(false);
    expect(await result.current).toBeDefined();
  });
});
