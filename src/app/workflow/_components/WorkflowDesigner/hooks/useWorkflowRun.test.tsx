import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { RUN_STOPPED } from '../constants';
import { useWorkflowRun } from './useWorkflowRun';

const fetchMock = vi.fn();

const live = {
  name: '流程',
  graph: { nodes: [], edges: [] } satisfies WorkflowGraph,
};

function sse(text: string, status = 200): Response {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
  return new Response(stream, { status, headers: { 'Content-Type': 'text/event-stream' } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useWorkflowRun', () => {
  it('接口失败时展示服务端文案，网络失败用兜底文案', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: '参数无效' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const { result } = renderHook(() => useWorkflowRun());
    let accepted = true;
    await act(async () => {
      accepted = await result.current.run('wf 1', { q: 'a' }, [], live);
    });
    expect(accepted).toBe(false);
    expect(result.current.running).toBe(false);
    expect(result.current.error).toBe('参数无效');

    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    await act(async () => {
      accepted = await result.current.run('wf 1', {}, [], live);
    });
    expect(accepted).toBe(false);
    expect(result.current.error).toBe('运行失败，请稍后重试');
  });

  it('播放 SSE 错误和正常结束', async () => {
    fetchMock.mockResolvedValueOnce(sse('event: error\ndata: {"message":"节点失败"}\n\n'));
    const { result } = renderHook(() => useWorkflowRun());
    await act(async () => {
      await result.current.run('wf-1', {}, [], live);
    });
    expect(result.current.error).toBe('节点失败');
    expect(result.current.running).toBe(false);

    fetchMock.mockResolvedValueOnce(sse('event: done\ndata: {"runId":"run-9"}\n\n'));
    let accepted = false;
    await act(async () => {
      accepted = await result.current.run('wf-1', {}, [], live);
    });
    expect(accepted).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.running).toBe(false);
  });

  it('停止会中止请求并记下已停止', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    const { result } = renderHook(() => useWorkflowRun());
    let pending: Promise<boolean> | undefined;
    act(() => {
      pending = result.current.run('wf-1', {}, [], live);
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    act(() => result.current.stop());
    await act(async () => {
      await pending;
    });
    expect(result.current.error).toBe(RUN_STOPPED);
    expect(result.current.running).toBe(false);
  });

  it('没有运行记录时不能继续；恢复后带上确认内容', async () => {
    const { result } = renderHook(() => useWorkflowRun());
    let continued = true;
    await act(async () => {
      continued = await result.current.resume({ nodeId: 'n1', text: '继续' }, [], live);
    });
    expect(continued).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => {
      result.current.hydrate({
        workflowId: 'wf-1',
        providerConfigs: [],
        runId: 'run-1',
        entries: [{ nodeId: 'n1', status: 'done', text: '预览' }],
        paused: {
          runId: 'run-1',
          nodeId: 'n1',
          mode: 'text',
          preview: '预览',
          choices: [],
        },
      });
    });
    expect(result.current.paused?.nodeId).toBe('n1');
    expect(result.current.entries).toHaveLength(1);

    fetchMock.mockResolvedValue(sse('event: done\ndata: {"runId":"run-1"}\n\n'));
    await act(async () => {
      continued = await result.current.resume(
        { nodeId: 'n1', text: '就这个', optionId: 'opt-1' },
        [],
        live,
      );
    });
    expect(continued).toBe(true);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toMatchObject({
      runId: 'run-1',
      confirm: { nodeId: 'n1', text: '就这个', optionId: 'opt-1' },
    });
  });
});
