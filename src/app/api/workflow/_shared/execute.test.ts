import { describe, expect, it } from 'vitest';
import { createDefaultGraph } from './default-graph';
import { executeWorkflow, matchConditionHandle, WorkflowExecutionError } from './execute';
import { DUPLICATE_OUTPUT_NAME_MESSAGE, EMPTY_OUTPUT_NAME_MESSAGE } from './constants';
import { parseWorkflowGraph } from './parse-graph';
import { interpolateTemplate } from './template';
import type { WorkflowGraph } from './types';

describe('interpolateTemplate', () => {
  it('替换已有字段，缺失引用变成空字符串', () => {
    const text = interpolateTemplate('你好 {{start.input}} / {{missing.field}}', {
      start: { input: '世界' },
    });
    expect(text).toBe('你好 世界 / ');
  });
});

describe('parseWorkflowGraph', () => {
  it('接受默认图', () => {
    const parsed = parseWorkflowGraph(createDefaultGraph());
    expect(parsed.ok).toBe(true);
  });

  it('旧大模型节点缺少开关时默认开启', () => {
    const graph = createDefaultGraph();
    const llm = graph.nodes.find((node) => node.id === 'llm');
    if (!llm || llm.data.kind !== 'llm') throw new Error('missing llm');
    const data: Record<string, unknown> = { ...llm.data };
    delete data.useLocation;
    delete data.webSearch;
    llm.data = data as typeof llm.data;
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const node = parsed.graph.nodes.find((item) => item.id === 'llm');
    expect(node?.data.kind === 'llm' && node.data.useLocation).toBe(true);
    expect(node?.data.kind === 'llm' && node.data.webSearch).toBe(true);
  });

  it('拒绝两个开始节点', () => {
    const graph = createDefaultGraph();
    graph.nodes.push({
      ...graph.nodes[0]!,
      id: 'start_2',
    });
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toContain('开始');
  });

  it('空输出名单独说明', () => {
    const graph = createDefaultGraph();
    const end = graph.nodes.find((node) => node.id === 'end');
    if (!end || end.data.kind !== 'end') throw new Error('missing end');
    end.data.outputs[0]!.name = '  ';
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(EMPTY_OUTPUT_NAME_MESSAGE);
  });

  it('重复输出名单独说明', () => {
    const graph = createDefaultGraph();
    const end = graph.nodes.find((node) => node.id === 'end');
    if (!end || end.data.kind !== 'end') throw new Error('missing end');
    end.data.outputs.push({ ...end.data.outputs[0]!, name: 'result' });
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(DUPLICATE_OUTPUT_NAME_MESSAGE);
  });

  it('拒绝有环的图', () => {
    const graph = createDefaultGraph();
    const llm = graph.nodes.find((node) => node.id === 'llm');
    if (!llm) throw new Error('missing llm');
    graph.nodes.push({ ...llm, id: 'llm2', position: { x: 400, y: 40 } });
    graph.edges = [
      { id: 'e1', source: 'start', target: 'llm' },
      { id: 'e2', source: 'llm', target: 'llm2' },
      { id: 'e3', source: 'llm2', target: 'llm' },
      { id: 'e4', source: 'llm2', target: 'end' },
    ];
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toContain('环');
  });
});

describe('executeWorkflow', () => {
  it('开始直达结束时带上输入', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: 'start',
          type: 'workflow',
          position: { x: 0, y: 0 },
          data: { kind: 'start', title: '开始', variables: [{ name: 'input', required: true }] },
        },
        {
          id: 'end',
          type: 'workflow',
          position: { x: 1, y: 0 },
          data: {
            kind: 'end',
            title: '结束',
            outputs: [{ name: 'result', sourceNodeId: 'start', sourceField: 'input' }],
          },
        },
      ],
      edges: [{ id: 'e1', source: 'start', target: 'end' }],
    };

    const result = await executeWorkflow({
      graph,
      inputs: { input: '你好' },
      runLlm: async () => 'unused',
    });
    expect(result.outputs).toEqual({ result: '你好' });
  });

  it('条件命中时跳过否则分支', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: 'start',
          type: 'workflow',
          position: { x: 0, y: 0 },
          data: { kind: 'start', title: '开始', variables: [{ name: 'input', required: true }] },
        },
        {
          id: 'cond',
          type: 'workflow',
          position: { x: 1, y: 0 },
          data: {
            kind: 'condition',
            title: '条件',
            cases: [
              {
                id: 'case_yes',
                sourceNodeId: 'start',
                sourceField: 'input',
                operator: 'eq',
                value: 'go',
              },
            ],
          },
        },
        {
          id: 'llm_yes',
          type: 'workflow',
          position: { x: 2, y: 0 },
          data: {
            kind: 'llm',
            title: '大模型',
            provider: 'deepseek',
            modelId: 'm',
            systemPrompt: '',
            userPrompt: '{{start.input}}',
            useLocation: true,
            webSearch: true,
          },
        },
        {
          id: 'end',
          type: 'workflow',
          position: { x: 3, y: 0 },
          data: {
            kind: 'end',
            title: '结束',
            outputs: [{ name: 'result', sourceNodeId: 'llm_yes', sourceField: 'text' }],
          },
        },
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'cond' },
        { id: 'e2', source: 'cond', target: 'llm_yes', sourceHandle: 'case_yes' },
        { id: 'e3', source: 'cond', target: 'end', sourceHandle: 'else' },
        { id: 'e4', source: 'llm_yes', target: 'end' },
      ],
    };

    const seen: string[] = [];
    const result = await executeWorkflow({
      graph,
      inputs: { input: 'go' },
      runLlm: async ({ user }) => {
        seen.push(user);
        return `答:${user}`;
      },
    });
    expect(seen).toEqual(['go']);
    expect(result.outputs).toEqual({ result: '答:go' });
  });

  it('否则分支不调用大模型', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: 'start',
          type: 'workflow',
          position: { x: 0, y: 0 },
          data: { kind: 'start', title: '开始', variables: [{ name: 'input', required: false }] },
        },
        {
          id: 'cond',
          type: 'workflow',
          position: { x: 1, y: 0 },
          data: {
            kind: 'condition',
            title: '条件',
            cases: [
              {
                id: 'case_yes',
                sourceNodeId: 'start',
                sourceField: 'input',
                operator: 'eq',
                value: 'go',
              },
            ],
          },
        },
        {
          id: 'llm_yes',
          type: 'workflow',
          position: { x: 2, y: 0 },
          data: {
            kind: 'llm',
            title: '大模型',
            provider: 'deepseek',
            modelId: 'm',
            systemPrompt: '',
            userPrompt: 'should-not-run',
            useLocation: true,
            webSearch: true,
          },
        },
        {
          id: 'end',
          type: 'workflow',
          position: { x: 3, y: 0 },
          data: {
            kind: 'end',
            title: '结束',
            outputs: [{ name: 'result', sourceNodeId: 'start', sourceField: 'input' }],
          },
        },
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'cond' },
        { id: 'e2', source: 'cond', target: 'llm_yes', sourceHandle: 'case_yes' },
        { id: 'e3', source: 'cond', target: 'end', sourceHandle: 'else' },
      ],
    };

    const result = await executeWorkflow({
      graph,
      inputs: { input: 'no' },
      runLlm: async () => {
        throw new Error('should not run');
      },
    });
    expect(result.outputs).toEqual({ result: 'no' });
  });

  it('必填输入为空时拒绝运行', async () => {
    const graph = createDefaultGraph();
    await expect(
      executeWorkflow({
        graph,
        inputs: { input: '  ' },
        runLlm: async () => 'x',
      }),
    ).rejects.toBeInstanceOf(WorkflowExecutionError);
  });
});

describe('matchConditionHandle', () => {
  it('包含空字符串时不命中', () => {
    const handle = matchConditionHandle(
      {
        kind: 'condition',
        title: '条件',
        cases: [
          {
            id: 'case_a',
            sourceNodeId: 'start',
            sourceField: 'input',
            operator: 'contains',
            value: '',
          },
        ],
      },
      { start: { input: 'abc' } },
    );
    expect(handle).toBe('else');
  });
});
