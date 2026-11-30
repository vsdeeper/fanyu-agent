import { describe, expect, it, vi } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import { createDefaultGraph } from './default-graph';
import {
  executeWorkflow,
  matchConditionHandle,
  WorkflowExecutionError,
  type ExecuteWorkflowResult,
} from './execute';
import {
  DUPLICATE_OUTPUT_NAME_MESSAGE,
  EMPTY_OUTPUT_NAME_MESSAGE,
  EMPTY_SPEECH_TEXT_MESSAGE,
  EMPTY_VOICE_MESSAGE,
  VOICE_READ_AUDIO_FIELD,
} from './constants';
import { parseWorkflowGraph } from './parse-graph';
import { displayPromptTokens, interpolateTemplate, storePromptTokens } from './template';
import type { ConfirmMode, WorkflowGraph, WorkflowNode } from './types';

function expectDone(result: ExecuteWorkflowResult) {
  expect(result.status).toBe('done');
  if (result.status !== 'done') throw new Error('expected done');
  return result;
}

function llmNode(id: string, userPrompt: string): WorkflowNode {
  return {
    id,
    type: 'workflow',
    position: { x: 0, y: 0 },
    data: {
      kind: 'llm',
      title: id,
      provider: 'deepseek',
      modelId: 'm',
      systemPrompt: '',
      userPrompt,
      useLocation: false,
      webSearch: false,
      wordCount: false,
    },
  };
}

function confirmGraph(mode: ConfirmMode): WorkflowGraph {
  return {
    nodes: [
      {
        id: 'start',
        type: 'workflow',
        position: { x: 0, y: 0 },
        data: {
          kind: 'start',
          title: '开始',
          variables: [{ key: 'input', name: '提示词', required: true }],
        },
      },
      llmNode('research', '{{start.input}}'),
      {
        id: 'confirm',
        type: 'workflow',
        position: { x: 2, y: 0 },
        data: { kind: 'confirm', title: '确认', mode },
      },
      llmNode('plan', '{{confirm.text}}'),
      {
        id: 'end',
        type: 'workflow',
        position: { x: 4, y: 0 },
        data: {
          kind: 'end',
          title: '结束',
          outputs: [{ name: 'result', sourceNodeId: 'plan', sourceField: 'text' }],
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'research' },
      { id: 'e2', source: 'research', target: 'confirm' },
      { id: 'e3', source: 'confirm', target: 'plan' },
      { id: 'e4', source: 'plan', target: 'end' },
    ],
  };
}

describe('interpolateTemplate', () => {
  it('替换已有字段，缺失引用变成空字符串', () => {
    const text = interpolateTemplate('你好 {{start.input}} / {{missing.field}}', {
      start: { input: '世界' },
    });
    expect(text).toBe('你好 世界 / ');
  });

  it('节点用标题、文本用中文名时也能替换', () => {
    const text = interpolateTemplate('{{选题调研.文本}}', { llm_1: { text: '正文' } }, [
      { id: 'llm_1', data: { title: '选题调研' } },
    ]);
    expect(text).toBe('正文');
  });

  it('编辑时把 id 显示成中文名，存回去仍是 id', () => {
    const presets = [{ id: 'de-ai', label: '反AI味' }];
    const variables = [{ value: 'llm_1.text', label: '选题调研 / 文本' }];
    const stored = '遵守 {{de-ai}}，依据 {{llm_1.text}}';
    const shown = displayPromptTokens(stored, presets, variables);
    expect(shown).toBe('遵守 {{反AI味}}，依据 {{选题调研.文本}}');
    expect(storePromptTokens(shown, presets, variables)).toBe(stored);
  });

  it('传给下游的正文不含选项 JSON', () => {
    const text = interpolateTemplate(
      '{{选题调研.文本}}',
      {
        llm_1: {
          text: '调研正文\n```json\n{"options":[{"id":"1","title":"题","detail":"详"}]}\n```',
          optionsJson: '不要传出',
        },
      },
      [{ id: 'llm_1', data: { title: '选题调研' } }],
    );
    expect(text).toBe('调研正文');
  });

  it('参考来源 JSON 不传给下游', () => {
    const text = interpolateTemplate(
      '{{选题调研.sourcesJson}}',
      { llm_1: { sourcesJson: '[{"title":"甲","url":"https://a.test"}]' } },
      [{ id: 'llm_1', data: { title: '选题调研' } }],
    );
    expect(text).toBe('');
  });
});

describe('parseWorkflowGraph', () => {
  it('接受默认图', () => {
    const parsed = parseWorkflowGraph(createDefaultGraph());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.graph.direction).toBeUndefined();
    const start = parsed.graph.nodes.find((node) => node.data.kind === 'start');
    expect(start?.data.kind === 'start' ? start.data.variables : []).toEqual([
      { key: 'input', name: '提示词', required: true },
    ]);
  });

  it('接受排布方向，缺省保持横向', () => {
    const graph = { ...createDefaultGraph(), direction: 'vertical' as const };
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.graph.direction).toBe('vertical');
  });

  it('拒绝未知排布方向', () => {
    const graph = { ...createDefaultGraph(), direction: 'diagonal' };
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
  });

  it('接受锁定画布', () => {
    const graph = { ...createDefaultGraph(), interactive: false as const };
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.graph.interactive).toBe(false);
  });

  it('可编辑时不写出锁定字段', () => {
    const graph = { ...createDefaultGraph(), interactive: true as const };
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.graph.interactive).toBeUndefined();
  });

  it('拒绝非布尔锁定值', () => {
    const graph = { ...createDefaultGraph(), interactive: 'no' };
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
  });

  it('接受右栏配置和运行', () => {
    for (const panel of ['config', 'run'] as const) {
      const parsed = parseWorkflowGraph({ ...createDefaultGraph(), panel });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.graph.panel).toBe(panel);
    }
  });

  it('拒绝未知右栏', () => {
    const parsed = parseWorkflowGraph({ ...createDefaultGraph(), panel: 'both' });
    expect(parsed.ok).toBe(false);
  });

  it('保留选中节点，未选中不落字段', () => {
    const graph = createDefaultGraph();
    graph.nodes = graph.nodes.map((node) =>
      node.id === 'llm' ? { ...node, selected: true } : { ...node, selected: false },
    );
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.graph.nodes.find((node) => node.id === 'llm')?.selected).toBe(true);
    expect(parsed.graph.nodes.find((node) => node.id === 'start')?.selected).toBeUndefined();
  });

  it('拒绝非布尔选中值', () => {
    const graph = createDefaultGraph();
    graph.nodes = graph.nodes.map((node) =>
      node.id === 'start' ? { ...node, selected: 'yes' as unknown as boolean } : node,
    );
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(false);
  });

  it('旧大模型节点缺少开关时默认开启', () => {
    const graph = createDefaultGraph();
    const llm = graph.nodes.find((node) => node.id === 'llm');
    if (!llm || llm.data.kind !== 'llm') throw new Error('missing llm');
    const data: Record<string, unknown> = { ...llm.data };
    delete data.useLocation;
    delete data.webSearch;
    delete data.wordCount;
    llm.data = data as typeof llm.data;
    const parsed = parseWorkflowGraph(graph);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const node = parsed.graph.nodes.find((item) => item.id === 'llm');
    expect(node?.data.kind === 'llm' && node.data.useLocation).toBe(true);
    expect(node?.data.kind === 'llm' && node.data.webSearch).toBe(true);
    expect(node?.data.kind === 'llm' && node.data.wordCount).toBe(true);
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
          data: {
            kind: 'start',
            title: '开始',
            variables: [{ key: 'input', name: '提示词', required: true }],
          },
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
      runLlm: async () => ({ text: 'unused', sources: [] }),
    });
    expect(expectDone(result).outputs).toEqual({ result: '你好' });
  });

  it('条件命中时跳过否则分支', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: 'start',
          type: 'workflow',
          position: { x: 0, y: 0 },
          data: {
            kind: 'start',
            title: '开始',
            variables: [{ key: 'input', name: '提示词', required: true }],
          },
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
            wordCount: true,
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
        return { text: `答:${user}`, sources: [] };
      },
    });
    expect(seen).toEqual(['go']);
    expect(expectDone(result).outputs).toEqual({ result: '答:go' });
  });

  it('否则分支不调用大模型', async () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: 'start',
          type: 'workflow',
          position: { x: 0, y: 0 },
          data: {
            kind: 'start',
            title: '开始',
            variables: [{ key: 'input', name: '提示词', required: false }],
          },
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
            wordCount: true,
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
    expect(expectDone(result).outputs).toEqual({ result: 'no' });
  });

  it('必填输入为空时拒绝运行', async () => {
    const graph = createDefaultGraph();
    await expect(
      executeWorkflow({
        graph,
        inputs: { input: '  ' },
        runLlm: async () => ({ text: 'x', sources: [] }),
      }),
    ).rejects.toBeInstanceOf(WorkflowExecutionError);
  });

  it('没有确认节点时一次跑完', async () => {
    const graph = createDefaultGraph();
    const llm = graph.nodes.find((node) => node.id === 'llm');
    if (!llm || llm.data.kind !== 'llm') throw new Error('missing llm');
    llm.data.modelId = 'm';
    const result = await executeWorkflow({
      graph,
      inputs: { input: '你好' },
      runLlm: async () => ({ text: '答完', sources: [] }),
    });
    expect(expectDone(result).outputs.result).toBe('答完');
  });

  it('大模型节点有参考来源时写入 sourcesJson', async () => {
    const graph = createDefaultGraph();
    const llm = graph.nodes.find((node) => node.id === 'llm');
    if (!llm || llm.data.kind !== 'llm') throw new Error('missing llm');
    llm.data.modelId = 'm';
    const sources = [{ title: '来源', url: 'https://s.test', blurb: '摘要' }];
    const result = await executeWorkflow({
      graph,
      inputs: { input: '你好' },
      runLlm: async () => ({ text: '答完', sources }),
    });
    expect(expectDone(result).nodeOutputs.llm?.sourcesJson).toBe(JSON.stringify(sources));
  });

  it('选择模式停在确认节点，不调用下游模型', async () => {
    const calls: string[] = [];
    const result = await executeWorkflow({
      graph: confirmGraph('choice'),
      inputs: { input: '科普' },
      runLlm: async ({ nodeId, user }) => {
        calls.push(`${nodeId}:${user}`);
        return {
          text: '说明\n```json\n{"options":[{"id":"1","title":"坏"\n```',
          sources: [],
          choices: [{ id: '1', title: '讲法', summary: '', detail: '先讲清楚' }],
        };
      },
    });
    expect(calls).toEqual(['research:科普']);
    expect(result.status).toBe('paused');
    if (result.status !== 'paused') return;
    expect(result.choices).toEqual([{ id: '1', title: '讲法', summary: '', detail: '先讲清楚' }]);
    expect(result.nodeOutputs.research?.text).toBe('说明');
    expect(result.nodeOutputs.research?.optionsJson).toBe(
      JSON.stringify({
        options: [{ id: '1', title: '讲法', summary: '', detail: '先讲清楚' }],
      }),
    );
    expect(result.nodeOutputs.plan).toBeUndefined();
  });

  it('恢复后下游只看到确认正文，且不再调用已完成的模型', async () => {
    const first = await executeWorkflow({
      graph: confirmGraph('choice'),
      inputs: { input: '科普' },
      runLlm: async () => ({
        text: [
          '```json',
          '{"options":[{"id":"1","title":"讲法","detail":"先讲清楚"}]}',
          '```',
        ].join('\n'),
        sources: [],
      }),
    });
    if (first.status !== 'paused') throw new Error('expected paused');

    const calls: string[] = [];
    const result = await executeWorkflow({
      graph: confirmGraph('choice'),
      inputs: { input: '科普' },
      priorOutputs: first.nodeOutputs,
      decisions: { confirm: { text: '讲法\n\n改过的说明' } },
      runLlm: async ({ nodeId, user }) => {
        calls.push(`${nodeId}:${user}`);
        return { text: '成稿', sources: [] };
      },
    });
    expect(calls).toEqual(['plan:讲法\n\n改过的说明']);
    expect(expectDone(result).outputs).toEqual({ result: '成稿' });
  });

  it('全文模式停住后按确认的正文继续', async () => {
    const first = await executeWorkflow({
      graph: confirmGraph('text'),
      inputs: { input: '科普' },
      runLlm: async () => ({ text: '全文稿', sources: [] }),
    });
    expect(first.status).toBe('paused');
    if (first.status !== 'paused') return;
    expect(first.preview).toBe('全文稿');
    expect(first.choices).toBeUndefined();

    const calls: string[] = [];
    const result = await executeWorkflow({
      graph: confirmGraph('text'),
      inputs: { input: '科普' },
      priorOutputs: first.nodeOutputs,
      decisions: { confirm: { text: '全文稿' } },
      runLlm: async ({ nodeId, user }) => {
        calls.push(`${nodeId}:${user}`);
        return { text: '成稿', sources: [] };
      },
    });
    expect(calls).toEqual(['plan:全文稿']);
    expect(expectDone(result).outputs).toEqual({ result: '成稿' });
  });
});

describe('executeWorkflow 声音朗读', () => {
  function voiceGraph(voiceId = 'voice-1', userPrompt = '{{start.topic}}'): WorkflowGraph {
    return {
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
          id: 'read',
          type: 'workflow',
          position: { x: 1, y: 0 },
          data: {
            kind: 'voiceRead',
            title: '声音朗读',
            provider: 'bailian',
            modelId: BAILIAN_SPEECH_MODEL_ID,
            voiceId,
            userPrompt,
            rate: 1.2,
            volume: 60,
            pitch: 3,
            style: 'gentle',
            bassBoost: true,
            format: 'mp3',
            sampleRate: 16000,
          },
        },
        {
          id: 'end',
          type: 'workflow',
          position: { x: 2, y: 0 },
          data: {
            kind: 'end',
            title: '结束',
            outputs: [{ name: '成片', sourceNodeId: 'read', sourceField: 'url' }],
          },
        },
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'read' },
        { id: 'e2', source: 'read', target: 'end' },
      ],
    };
  }

  it('用上游文本合成，并写出本地音频地址', async () => {
    const calls: { text: string; voiceId: string; pitch: number; style: string; format: string }[] =
      [];
    const result = await executeWorkflow({
      graph: voiceGraph(),
      inputs: { topic: '早上好' },
      runLlm: async () => ({ text: '', sources: [] }),
      runSpeech: async (args) => {
        calls.push({
          text: args.text,
          voiceId: args.voiceId,
          pitch: args.pitch,
          style: args.style,
          format: args.format,
        });
        return { url: '/api/workflow/audio/asset-1', voiceId: args.voiceId };
      },
    });
    expect(calls).toEqual([
      { text: '早上好', voiceId: 'voice-1', pitch: 3, style: 'gentle', format: 'mp3' },
    ]);
    const done = expectDone(result);
    expect(done.nodeOutputs.read).toEqual({
      [VOICE_READ_AUDIO_FIELD]: '/api/workflow/audio/asset-1',
      voiceId: 'voice-1',
    });
    expect(done.outputs).toEqual({ 成片: '/api/workflow/audio/asset-1' });
  });

  it('没有音色或不调用合成时失败，且不会去复刻', async () => {
    const speech = vi.fn();
    await expect(
      executeWorkflow({
        graph: voiceGraph(''),
        inputs: { topic: '早上好' },
        runLlm: async () => ({ text: '', sources: [] }),
        runSpeech: speech,
      }),
    ).rejects.toThrow(EMPTY_VOICE_MESSAGE);
    expect(speech).not.toHaveBeenCalled();

    await expect(
      executeWorkflow({
        graph: voiceGraph('voice-1', '   '),
        inputs: { topic: '早上好' },
        runLlm: async () => ({ text: '', sources: [] }),
        runSpeech: speech,
      }),
    ).rejects.toThrow(EMPTY_SPEECH_TEXT_MESSAGE);
    expect(speech).not.toHaveBeenCalled();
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
