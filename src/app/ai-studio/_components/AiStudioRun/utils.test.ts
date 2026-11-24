import { describe, expect, it } from 'vitest';
import type { AiStudioTaskDetail } from '@/app/api/ai-studio/_shared/types';
import type { WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { buildRunSteps } from './utils';

const graph: WorkflowGraph = {
  nodes: [
    {
      id: 'start',
      type: 'workflow',
      position: { x: 0, y: 0 },
      data: {
        kind: 'start',
        title: '开始',
        variables: [{ key: 'input', name: 'input', required: true }],
      },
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
        userPrompt: '写',
        useLocation: false,
        webSearch: false,
        wordCount: true,
      },
    },
    {
      id: 'llmOff',
      type: 'workflow',
      position: { x: 0, y: 160 },
      data: {
        kind: 'llm',
        title: '不计',
        provider: 'deepseek',
        modelId: 'm',
        systemPrompt: '',
        userPrompt: '写',
        useLocation: false,
        webSearch: false,
        wordCount: false,
      },
    },
    {
      id: 'end',
      type: 'workflow',
      position: { x: 0, y: 240 },
      data: {
        kind: 'end',
        title: '结束',
        outputs: [
          { name: 'result', sourceNodeId: 'llm', sourceField: 'text' },
          { name: 'other', sourceNodeId: 'llmOff', sourceField: 'text' },
        ],
      },
    },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'llm' },
    { id: 'e2', source: 'llm', target: 'end' },
  ],
};

function detail(patch: Partial<AiStudioTaskDetail> = {}): AiStudioTaskDetail {
  return {
    id: 'task-1',
    studioId: 'studio-1',
    name: '使用',
    status: 'done',
    inputs: {},
    nodeOutputs: {
      llm: { text: '你好，世界' },
      llmOff: { text: '不要算' },
      end: { result: '成稿啊', other: '不要算' },
    },
    pausedNodeId: null,
    activeNodeId: null,
    activeText: '',
    error: null,
    paused: null,
    graph,
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...patch,
  };
}

describe('buildRunSteps 字数', () => {
  it('开启的大模型统计正文，关闭的不显示', () => {
    const steps = buildRunSteps(detail());
    expect(steps.find((step) => step.nodeId === 'llm')?.wordCount).toBe(5);
    expect(steps.find((step) => step.nodeId === 'llmOff')?.wordCount).toBeNull();
  });

  it('结束节点只统计已开启来源的字段正文', () => {
    const steps = buildRunSteps(detail());
    expect(steps.find((step) => step.nodeId === 'end')?.wordCount).toBe(3);
  });

  it('还没走到的节点不显示字数', () => {
    const steps = buildRunSteps(detail({ nodeOutputs: {}, status: 'idle' }));
    expect(steps.every((step) => step.wordCount == null)).toBe(true);
  });

  it('流式正文按当前已写出的字数计', () => {
    const steps = buildRunSteps(
      detail({
        status: 'running',
        activeNodeId: 'llm',
        activeText: '你好 世界\n',
        nodeOutputs: {},
      }),
    );
    expect(steps.find((step) => step.nodeId === 'llm')?.wordCount).toBe(4);
  });
});

describe('buildRunSteps 确认节点', () => {
  function confirmDetail(patch: Partial<AiStudioTaskDetail> = {}): AiStudioTaskDetail {
    const base = detail();
    return detail({
      graph: {
        nodes: [
          ...base.graph.nodes,
          {
            id: 'confirm',
            type: 'workflow',
            position: { x: 0, y: 200 },
            data: { kind: 'confirm', title: '确认', mode: 'text' },
          },
        ],
        edges: [...base.graph.edges, { id: 'e3', source: 'llm', target: 'confirm' }],
      },
      status: 'done',
      nodeOutputs: { ...base.nodeOutputs, confirm: { text: '定稿' } },
      ...patch,
    });
  }

  it('已经跑过的确认节点锁住，正停在该节点时不锁', () => {
    expect(
      buildRunSteps(confirmDetail()).find((step) => step.nodeId === 'confirm')?.confirm?.settled,
    ).toBe(true);
    const paused = buildRunSteps(
      confirmDetail({
        status: 'paused',
        pausedNodeId: 'confirm',
        nodeOutputs: { llm: { text: '你好，世界' }, confirm: { text: '旧决定' } },
        paused: { nodeId: 'confirm', mode: 'text', preview: '预览', choices: [] },
      }),
    );
    expect(paused.find((step) => step.nodeId === 'confirm')?.confirm?.settled).toBe(false);
  });
});
