import { act, renderHook, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/components/theme/ThemeProvider';
import type { AiStudioTaskDetail } from '@/app/api/ai-studio/_shared/types';

vi.mock('client-only', () => ({}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
}));
const push = vi.hoisted(() => vi.fn());
const getUserLocation = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('@/lib/client/api-client', () => ({
  apiGet: (...args: unknown[]) => api.apiGet(...args),
  apiPost: (...args: unknown[]) => api.apiPost(...args),
  apiPatch: (...args: unknown[]) => api.apiPatch(...args),
}));

vi.mock('@/lib/client/user-location', () => ({
  getUserLocation: () => getUserLocation(),
}));

import { useAiStudioRun } from './useAiStudioRun';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

function detail(status: AiStudioTaskDetail['status'], useLocation = false): AiStudioTaskDetail {
  return {
    id: 'task-1',
    studioId: 'studio-1',
    name: '使用',
    status,
    inputs: {},
    nodeOutputs: {},
    pausedNodeId: null,
    activeNodeId: null,
    activeText: '',
    error: null,
    paused: null,
    updatedAt: '2026-01-01T00:00:00.000Z',
    graph: {
      nodes: [
        {
          id: 'start',
          type: 'workflow',
          position: { x: 0, y: 0 },
          data: { kind: 'start', title: '开始', variables: [] },
        },
        {
          id: 'llm',
          type: 'workflow',
          position: { x: 0, y: 80 },
          data: {
            kind: 'llm',
            title: '模型',
            provider: 'deepseek',
            modelId: 'm',
            systemPrompt: '',
            userPrompt: '你好',
            useLocation,
            webSearch: false,
            wordCount: false,
          },
        },
      ],
      edges: [{ id: 'e1', source: 'start', target: 'llm' }],
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  api.apiGet.mockReset();
  api.apiPost.mockReset();
  api.apiPatch.mockReset();
  api.apiPatch.mockResolvedValue(undefined);
  push.mockReset();
  getUserLocation.mockReset();
});

describe('useAiStudioRun', () => {
  it('详情失败时标记缺失', async () => {
    api.apiGet.mockRejectedValue(new Error('404'));
    const { result } = renderHook(() => useAiStudioRun('studio-1', 'task-1'), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.missing).toBe(true);
    expect(result.current.detail).toBeNull();
  });

  it('开始时带上城市，停止后重新读取，返回任务列表', async () => {
    api.apiGet.mockResolvedValue(detail('idle', true));
    getUserLocation.mockResolvedValue({
      type: 'approximate',
      country: 'CN',
      city: '上海',
    });
    const { result } = renderHook(() => useAiStudioRun('studio-1', 'task-1'), { wrapper });
    await waitFor(() => expect(result.current.detail?.status).toBe('idle'));

    api.apiPost.mockResolvedValue(undefined);
    api.apiGet.mockResolvedValue(detail('running', true));
    await act(async () => {
      await result.current.start({ topic: '风扇' });
    });
    expect(api.apiPost).toHaveBeenCalledWith(
      '/api/ai-studio/studio-1/tasks/task-1/run',
      expect.objectContaining({
        inputs: { topic: '风扇' },
        userLocation: expect.objectContaining({ city: '上海' }),
      }),
    );

    api.apiGet.mockResolvedValue(detail('stopped', true));
    await act(async () => {
      await result.current.stop();
    });
    expect(api.apiPost).toHaveBeenCalledWith('/api/ai-studio/studio-1/tasks/task-1/stop');

    act(() => result.current.back());
    expect(push).toHaveBeenCalledWith('/ai-studio/studio-1');
  });

  it('运行中不提交输入草稿，空闲时延迟保存', async () => {
    api.apiGet.mockResolvedValue(detail('running'));
    const running = renderHook(() => useAiStudioRun('studio-1', 'task-1'), { wrapper });
    await waitFor(() => expect(running.result.current.detail?.status).toBe('running'));
    act(() => running.result.current.saveInputs({ topic: '不存' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 450));
    });
    expect(api.apiPatch).not.toHaveBeenCalled();
    running.unmount();

    api.apiGet.mockResolvedValue(detail('idle'));
    const idle = renderHook(() => useAiStudioRun('studio-1', 'task-1'), { wrapper });
    await waitFor(() => expect(idle.result.current.detail?.status).toBe('idle'));
    act(() => idle.result.current.saveInputs({ topic: '草稿' }));
    await waitFor(() =>
      expect(api.apiPatch).toHaveBeenCalledWith(
        '/api/ai-studio/studio-1/tasks/task-1',
        { inputs: { topic: '草稿' } },
        { silent: true },
      ),
    );
    idle.unmount();
  });

  it('没有详情时开始不会发请求', async () => {
    api.apiGet.mockRejectedValue(new Error('404'));
    const { result } = renderHook(() => useAiStudioRun('studio-1', 'task-1'), { wrapper });
    await waitFor(() => expect(result.current.missing).toBe(true));
    await act(async () => {
      await result.current.start({});
    });
    expect(api.apiPost).not.toHaveBeenCalled();
  });
});
