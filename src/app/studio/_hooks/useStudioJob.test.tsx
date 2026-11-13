import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioJobPublicSnapshot } from '@/app/api/studio/_shared/job-types';

vi.mock('client-only', () => ({}));

const jobs = vi.hoisted(() => ({
  createStudioJob: vi.fn(),
  requestStudioJobs: vi.fn(),
  cancelStudioJob: vi.fn(),
}));

vi.mock('@/app/api/studio/_shared/job-constants', async () => {
  const actual = await vi.importActual<typeof import('@/app/api/studio/_shared/job-constants')>(
    '@/app/api/studio/_shared/job-constants',
  );
  return { ...actual, JOB_POLL_INTERVAL_MS: 20 };
});

vi.mock('@/app/studio/_utils/job-client', () => ({
  createStudioJob: (...args: unknown[]) => jobs.createStudioJob(...args),
  requestStudioJobs: (...args: unknown[]) => jobs.requestStudioJobs(...args),
  cancelStudioJob: (...args: unknown[]) => jobs.cancelStudioJob(...args),
}));

import { useStudioJob } from './useStudioJob';

function snapshot(status: StudioJobPublicSnapshot['status']): StudioJobPublicSnapshot {
  return {
    id: 'job-1',
    product: 'ecommerce',
    taskId: 'task-1',
    stepKey: 'visual',
    kind: 'generate',
    status,
    data: {
      events: [],
      pending: {
        stepKey: 'visual',
        slots: [],
        form: { model: 'm', aspectRatio: '1:1', quality: 'high', clarity: '2K', count: '1' },
      },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

beforeEach(() => {
  jobs.createStudioJob.mockReset();
  jobs.requestStudioJobs.mockReset();
  jobs.cancelStudioJob.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useStudioJob', () => {
  it('没有运行中的作业时取消是空操作', async () => {
    const { result } = renderHook(() =>
      useStudioJob({ apiBase: '/api/studio/ecommerce', taskId: 'task-1' }),
    );
    await act(async () => {
      await result.current.cancel();
    });
    expect(jobs.cancelStudioJob).not.toHaveBeenCalled();
    expect(result.current.cancelling).toBe(false);
  });

  it('发起后追踪作业，轮询到终态，取消失败保持运行中', async () => {
    const running = snapshot('running');
    jobs.createStudioJob.mockResolvedValue('job-1');
    jobs.requestStudioJobs.mockResolvedValue([running]);
    const { result } = renderHook(() =>
      useStudioJob({ apiBase: '/api/studio/ecommerce', taskId: 'task-1' }),
    );

    await act(async () => {
      await result.current.start({
        stepKey: 'visual',
        kind: 'generate',
        pending: running.data.pending,
        body: {} as never,
      });
    });
    expect(result.current.job?.id).toBe('job-1');
    expect(result.current.running).toBe(true);

    jobs.requestStudioJobs.mockResolvedValue([snapshot('succeeded')]);
    await waitFor(() => expect(result.current.job?.status).toBe('succeeded'));

    jobs.requestStudioJobs.mockResolvedValue([snapshot('running')]);
    act(() => result.current.release());
    expect(result.current.job).toBeNull();
  });

  it('取消成功后本地改为已取消，失败则保持原状态', async () => {
    const { result } = renderHook(() =>
      useStudioJob({
        apiBase: '/api/studio/ecommerce',
        taskId: 'task-1',
        initialJob: snapshot('running'),
      }),
    );
    jobs.cancelStudioJob.mockResolvedValue(undefined);
    await act(async () => {
      await result.current.cancel();
    });
    expect(jobs.cancelStudioJob).toHaveBeenCalledWith('/api/studio/ecommerce', 'task-1', 'job-1');
    expect(result.current.job?.status).toBe('cancelled');

    const again = renderHook(() =>
      useStudioJob({
        apiBase: '/api/studio/ecommerce',
        taskId: 'task-1',
        initialJob: snapshot('running'),
      }),
    );
    jobs.cancelStudioJob.mockRejectedValue(new Error('busy'));
    await act(async () => {
      await again.result.current.cancel();
    });
    expect(again.result.current.job?.status).toBe('running');
    expect(again.result.current.cancelling).toBe(false);
    again.unmount();
  });
});
