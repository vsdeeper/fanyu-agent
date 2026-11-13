import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/components/theme/ThemeProvider';

vi.mock('client-only', () => ({}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh }),
  usePathname: () => '/chat/manage',
}));

vi.mock('@/lib/client/api-client', () => ({
  apiGet: (...args: unknown[]) => api.apiGet(...args),
  apiPost: (...args: unknown[]) => api.apiPost(...args),
  apiDelete: (...args: unknown[]) => api.apiDelete(...args),
}));

import { useChatManageList } from './useChatManageList';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

const chat = {
  id: 'c1',
  title: '风扇选型',
  createdAt: '2026-01-02T00:00:00.000Z',
  updatedAt: '2026-01-03T00:00:00.000Z',
};

beforeEach(() => {
  api.apiGet.mockReset();
  api.apiPost.mockReset();
  api.apiDelete.mockReset();
  refresh.mockReset();
  api.apiGet.mockResolvedValue({ items: [chat] });
});

describe('useChatManageList', () => {
  it('加载列表，查询带上名称和日期，重置后清空条件', async () => {
    const { result } = renderHook(() => useChatManageList(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([chat]);

    act(() => {
      result.current.onSearch({
        title: '  风扇  ',
        createdRange: [
          { toDate: () => new Date(2026, 0, 2) },
          { toDate: () => new Date(2026, 0, 3) },
        ],
      });
    });
    await waitFor(() => expect(api.apiGet.mock.calls.length).toBeGreaterThan(1));
    const url = String(api.apiGet.mock.calls.at(-1)?.[0]);
    expect(url).toContain('title=');
    expect(url).toContain('createdFrom=');
    expect(url).toContain('createdTo=');

    act(() => result.current.onReset());
    await waitFor(() => expect(String(api.apiGet.mock.calls.at(-1)?.[0])).toBe('/api/chats'));
  });

  it('列表失败时清空', async () => {
    api.apiGet.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useChatManageList(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([]);
  });

  it('未选中时不弹确认；确认后批量删除', async () => {
    const user = userEvent.setup();
    const { result } = renderHook(() => useChatManageList(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.onBatchDelete());
    expect(screen.queryByText(/确认批量删除/)).not.toBeInTheDocument();

    act(() => result.current.setSelectedRowKeys(['c1', 'c2']));
    act(() => result.current.onBatchDelete());
    expect((await screen.findAllByText('确认批量删除？（2 条）')).length).toBeGreaterThan(0);

    api.apiPost.mockResolvedValue({ deleted: 2 });
    await user.click(screen.getByRole('button', { name: /删\s*除/ }));
    await waitFor(() =>
      expect(api.apiPost).toHaveBeenCalledWith('/api/chats/batch-delete', { ids: ['c1', 'c2'] }),
    );
    expect(refresh).toHaveBeenCalled();
    expect(await screen.findByText('已删除 2 条对话')).toBeInTheDocument();
  });
});
