import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/components/theme/ThemeProvider';

vi.mock('client-only', () => ({}));

const requestStudioTasks = vi.hoisted(() => vi.fn());
const apiDelete = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

vi.mock('@/app/api/studio/_shared/job-constants', async () => {
  const actual = await vi.importActual<typeof import('@/app/api/studio/_shared/job-constants')>(
    '@/app/api/studio/_shared/job-constants',
  );
  return { ...actual, TASK_LIST_RUNNING_REFRESH_MS: 20 };
});

vi.mock('@/app/studio/_utils/task-list', async () => {
  const actual = await vi.importActual<typeof import('@/app/studio/_utils/task-list')>(
    '@/app/studio/_utils/task-list',
  );
  return {
    ...actual,
    requestStudioTasks: (...args: unknown[]) => requestStudioTasks(...args),
  };
});

vi.mock('@/lib/client/api-client', () => ({
  apiDelete: (...args: unknown[]) => apiDelete(...args),
}));

import { useStudioTaskList } from './useStudioTaskList';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

type Item = { id: string; runningStepKey?: string };

let handlers: {
  onDelete: (task: Item) => Promise<void>;
};

beforeEach(() => {
  requestStudioTasks.mockReset();
  apiDelete.mockReset();
  push.mockReset();
});

describe('useStudioTaskList', () => {
  it('加载失败时清空，搜索回到第一页，改页大小也回到第一页', async () => {
    requestStudioTasks.mockResolvedValue({ items: [{ id: 't1' }], total: 1 });
    const { result } = renderHook(
      () =>
        useStudioTaskList<Item, { id: string }>({
          apiBase: '/api/studio/ecommerce',
          getEditorPath: (task) => `/studio/ecommerce/${task.id}`,
          createColumns: () => [],
        }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([{ id: 't1' }]);

    act(() => result.current.onSearch({ name: '  主图  ' }));
    await waitFor(() =>
      expect(requestStudioTasks).toHaveBeenCalledWith('/api/studio/ecommerce', {
        current: 1,
        pageSize: 10,
        name: '主图',
      }),
    );

    act(() => result.current.onReset());
    await waitFor(() =>
      expect(requestStudioTasks).toHaveBeenLastCalledWith('/api/studio/ecommerce', {
        current: 1,
        pageSize: 10,
        name: undefined,
      }),
    );

    act(() => {
      result.current.onTableChange?.(
        { current: 4, pageSize: 20 },
        {},
        {},
        { currentDataSource: [], action: 'paginate' },
      );
    });
    await waitFor(() =>
      expect(requestStudioTasks).toHaveBeenLastCalledWith('/api/studio/ecommerce', {
        current: 1,
        pageSize: 20,
        name: undefined,
      }),
    );

    requestStudioTasks.mockRejectedValueOnce(new Error('down'));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.items).toEqual([]);
    expect(result.current.total).toBe(0);
  });

  it('有运行中任务时静默刷新，删除和创建会提示并跳转', async () => {
    requestStudioTasks.mockResolvedValue({
      items: [{ id: 't1', runningStepKey: 'visual' }],
      total: 1,
    });
    const { result } = renderHook(
      () =>
        useStudioTaskList<Item, { id: string }>({
          apiBase: '/api/studio/ecommerce',
          getEditorPath: (task) => `/studio/ecommerce/${task.id}`,
          createColumns: (next) => {
            handlers = next;
            return [];
          },
        }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    const calls = requestStudioTasks.mock.calls.length;
    await waitFor(() => expect(requestStudioTasks.mock.calls.length).toBeGreaterThan(calls));
    expect(result.current.loading).toBe(false);

    apiDelete.mockResolvedValue(null);
    await act(async () => {
      await handlers.onDelete({ id: 't1', runningStepKey: 'visual' });
    });
    expect(apiDelete).toHaveBeenCalledWith('/api/studio/ecommerce/tasks/t1');
    expect(await screen.findByText('任务已删除')).toBeInTheDocument();

    act(() => result.current.handleCreateSuccess({ id: 't2' }));
    expect(push).toHaveBeenCalledWith('/studio/ecommerce/t2');
    expect(await screen.findByText('任务创建成功')).toBeInTheDocument();
  });
});
