import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server/stop-on-signal', () => ({
  onProcessSignal: vi.fn(),
}));

import type { WorkflowGraph } from '@/app/api/workflow/_shared/types';
import type { AiStudioTaskRecord } from './tasks';
import { noteTaskRunText, releaseTaskRun, tryRegisterTaskRun } from './live';
import { toTaskDetail } from './view';

const graph: WorkflowGraph = {
  nodes: [
    {
      id: 'start',
      type: 'workflow',
      position: { x: 0, y: 0 },
      data: {
        kind: 'start',
        title: '开始',
        variables: [{ key: 'topic', name: '主题', required: true }],
      },
    },
    {
      id: 'llm',
      type: 'workflow',
      position: { x: 1, y: 0 },
      data: {
        kind: 'llm',
        title: '大模型',
        provider: 'deepseek',
        modelId: 'm',
        systemPrompt: '',
        userPrompt: '',
        useLocation: false,
        webSearch: false,
        wordCount: false,
      },
    },
    {
      id: 'confirm',
      type: 'workflow',
      position: { x: 2, y: 0 },
      data: { kind: 'confirm', title: '确认', mode: 'text' },
    },
    {
      id: 'end',
      type: 'workflow',
      position: { x: 3, y: 0 },
      data: {
        kind: 'end',
        title: '结束',
        outputs: [{ name: 'result', sourceNodeId: 'llm', sourceField: 'text' }],
      },
    },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'llm' },
    { id: 'e2', source: 'llm', target: 'confirm' },
    { id: 'e3', source: 'confirm', target: 'end' },
  ],
};

function task(patch: Partial<AiStudioTaskRecord> = {}): AiStudioTaskRecord {
  return {
    id: 'task-1',
    studioId: 'studio-1',
    name: '任务',
    status: 'idle',
    inputs: { topic: '茶' },
    nodeOutputs: {},
    pausedNodeId: null,
    activeNodeId: null,
    error: null,
    createdAt: '2020-01-01T00:00:00.000Z',
    updatedAt: '2020-01-02T00:00:00.000Z',
    ...patch,
  };
}

beforeEach(() => {
  releaseTaskRun('task-1');
});

describe('toTaskDetail', () => {
  it('运行中优先展示本进程正在写的节点和半截正文', () => {
    tryRegisterTaskRun('task-1');
    noteTaskRunText('task-1', 'llm', '半截');

    const detail = toTaskDetail(
      task({ status: 'running', activeNodeId: 'end', error: '旧错误' }),
      graph,
    );

    expect(detail.activeNodeId).toBe('llm');
    expect(detail.activeText).toBe('半截');
    expect(detail.error).toBe('旧错误');
    expect(detail.graph).toBe(graph);
    expect(detail.paused).toBeNull();
  });

  it('本进程没有这次运行时，回退到库里的当前节点，正文为空', () => {
    const detail = toTaskDetail(task({ status: 'running', activeNodeId: 'end' }), graph);
    expect(detail.activeNodeId).toBe('end');
    expect(detail.activeText).toBe('');
  });

  it('不在运行时不带半截正文，暂停中的确认节点合成卡片', () => {
    tryRegisterTaskRun('task-1');
    noteTaskRunText('task-1', 'llm', '不该出现');

    const detail = toTaskDetail(
      task({
        status: 'paused',
        pausedNodeId: 'confirm',
        activeNodeId: 'llm',
        nodeOutputs: { llm: { text: '预览正文' } },
      }),
      graph,
    );

    expect(detail.activeNodeId).toBeNull();
    expect(detail.activeText).toBe('');
    expect(detail.paused).toEqual({
      nodeId: 'confirm',
      mode: 'text',
      preview: '预览正文',
      choices: [],
    });
  });

  it('暂停点已经不是确认节点时没有卡片', () => {
    const detail = toTaskDetail(
      task({ status: 'paused', pausedNodeId: 'llm', nodeOutputs: { llm: { text: '正文' } } }),
      graph,
    );
    expect(detail.paused).toBeNull();
    expect(detail.inputs).toEqual({ topic: '茶' });
    expect(detail.nodeOutputs).toEqual({ llm: { text: '正文' } });
  });
});
