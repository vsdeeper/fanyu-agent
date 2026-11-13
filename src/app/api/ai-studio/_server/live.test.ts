import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server/stop-on-signal', () => ({
  onProcessSignal: vi.fn(),
}));

import {
  abortAllAiStudioRuns,
  abortTaskRun,
  beginTaskRunNode,
  clearTaskRunText,
  isTaskRunRegistered,
  noteTaskRunText,
  readTaskRunText,
  releaseTaskRun,
  tryRegisterTaskRun,
} from './live';

/** 登记表挂在 globalThis 上，用例之间清掉，避免下一条读到上一条的半截正文。 */
function clearLiveRuns(): void {
  const g = globalThis as {
    __aiAgentAiStudioRuns?: { runs: Map<string, { controller: AbortController }> };
  };
  const runs = g.__aiAgentAiStudioRuns?.runs;
  if (!runs) return;
  for (const live of runs.values()) {
    if (!live.controller.signal.aborted) live.controller.abort();
  }
  runs.clear();
}

beforeEach(clearLiveRuns);

describe('任务运行登记', () => {
  it('第一次登记返回控制器，同一任务再登记返回 null', () => {
    const controller = tryRegisterTaskRun('task-1');
    expect(controller).toBeInstanceOf(AbortController);
    expect(isTaskRunRegistered('task-1')).toBe(true);
    expect(tryRegisterTaskRun('task-1')).toBeNull();
    expect(readTaskRunText('missing')).toEqual({ nodeId: null, text: '' });

    releaseTaskRun('task-1');
    expect(isTaskRunRegistered('task-1')).toBe(false);
    expect(tryRegisterTaskRun('task-1')).toBeInstanceOf(AbortController);
  });

  it('同一节点追加增量，换节点时清掉上一段', () => {
    tryRegisterTaskRun('task-1');
    noteTaskRunText('task-1', 'llm', '你');
    noteTaskRunText('task-1', 'llm', '好');
    expect(readTaskRunText('task-1')).toEqual({ nodeId: 'llm', text: '你好' });

    noteTaskRunText('task-1', 'next', '再');
    expect(readTaskRunText('task-1')).toEqual({ nodeId: 'next', text: '再' });
  });

  it('节点开始和落库都会清掉内存里的正文', () => {
    tryRegisterTaskRun('task-1');
    noteTaskRunText('task-1', 'llm', '你好');
    beginTaskRunNode('task-1', 'confirm');
    expect(readTaskRunText('task-1')).toEqual({ nodeId: 'confirm', text: '' });

    noteTaskRunText('task-1', 'confirm', '新');
    clearTaskRunText('task-1');
    expect(readTaskRunText('task-1')).toEqual({ nodeId: null, text: '' });

    expect(() => beginTaskRunNode('missing', 'llm')).not.toThrow();
    expect(() => clearTaskRunText('missing')).not.toThrow();
  });

  it('中止后不再追加；没登记时中止返回 false', () => {
    const controller = tryRegisterTaskRun('task-1');
    noteTaskRunText('task-1', 'llm', '一');
    expect(abortTaskRun('task-1')).toBe(true);
    expect(controller?.signal.aborted).toBe(true);
    noteTaskRunText('task-1', 'llm', '二');
    expect(readTaskRunText('task-1')).toEqual({ nodeId: 'llm', text: '一' });
    expect(abortTaskRun('task-1')).toBe(true);

    releaseTaskRun('task-1');
    expect(abortTaskRun('task-1')).toBe(false);
    expect(abortTaskRun('missing')).toBe(false);
  });

  it('一次中止本进程里全部运行', () => {
    const first = tryRegisterTaskRun('task-1');
    const second = tryRegisterTaskRun('task-2');
    abortAllAiStudioRuns();
    expect(first?.signal.aborted).toBe(true);
    expect(second?.signal.aborted).toBe(true);
    expect(isTaskRunRegistered('task-1')).toBe(true);
    expect(isTaskRunRegistered('task-2')).toBe(true);
  });
});
