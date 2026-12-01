import { describe, expect, it } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import {
  DUPLICATE_VARIABLE_KEY_MESSAGE,
  VARIABLE_KEY_INVALID_MESSAGE,
  VARIABLE_NAME_REQUIRED_MESSAGE,
} from './constants';
import { parseWorkflowGraph } from './parse-graph';

/** 最小合法图：开始 → 结束，结束输出引用开始节点的 input 字段。 */
function startEndGraph(variables: unknown) {
  return {
    nodes: [
      {
        id: 'start',
        type: 'workflow',
        position: { x: 0, y: 0 },
        data: { kind: 'start', title: '开始', variables },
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
}

describe('parseWorkflowGraph 开始变量归一化', () => {
  it('旧格式变量迁移为 key/name', () => {
    const parsed = parseWorkflowGraph(startEndGraph([{ name: 'input', required: true }]));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const start = parsed.graph.nodes.find((node) => node.data.kind === 'start');
      const variables = start?.data.kind === 'start' ? start.data.variables : [];
      expect(variables).toEqual([{ key: 'input', name: 'input', required: true }]);
    }
  });

  it('新格式变量名为空时说明原因', () => {
    const parsed = parseWorkflowGraph(
      startEndGraph([{ key: 'input', name: '  ', required: true }]),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(VARIABLE_NAME_REQUIRED_MESSAGE);
  });

  it('新格式缺少变量名时说明原因', () => {
    const parsed = parseWorkflowGraph(startEndGraph([{ key: 'input', required: true }]));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(VARIABLE_NAME_REQUIRED_MESSAGE);
  });

  it('新格式变量名去掉首尾空白', () => {
    const parsed = parseWorkflowGraph(
      startEndGraph([{ key: 'input', name: ' 提示词 ', required: true }]),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const start = parsed.graph.nodes.find((node) => node.data.kind === 'start');
      const variables = start?.data.kind === 'start' ? start.data.variables : [];
      expect(variables).toEqual([{ key: 'input', name: '提示词', required: true }]);
    }
  });

  it('新格式 Key 不合法时说明原因', () => {
    const parsed = parseWorkflowGraph(
      startEndGraph([{ key: '1input', name: '提示词', required: true }]),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(VARIABLE_KEY_INVALID_MESSAGE);
  });

  it('重复的变量 Key 单独说明', () => {
    const parsed = parseWorkflowGraph(
      startEndGraph([
        { key: 'input', name: '甲', required: true },
        { key: 'input', name: '乙', required: false },
      ]),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(DUPLICATE_VARIABLE_KEY_MESSAGE);
  });

  it('旧格式重复的技术标识单独说明', () => {
    const parsed = parseWorkflowGraph(
      startEndGraph([
        { name: 'input', required: true },
        { name: ' input ', required: false },
      ]),
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.message).toBe(DUPLICATE_VARIABLE_KEY_MESSAGE);
  });

  it('新格式合法变量保留', () => {
    const parsed = parseWorkflowGraph(
      startEndGraph([{ key: 'input', name: '提示词', required: true }]),
    );
    expect(parsed.ok).toBe(true);
  });
});

describe('parseWorkflowGraph 声音朗读', () => {
  it('可以保存声音朗读节点', () => {
    const graph = startEndGraph([{ key: 'input', name: '提示词', required: true }]);
    const input: unknown = {
      nodes: [
        graph.nodes[0],
        {
          id: 'read',
          type: 'workflow',
          position: { x: 1, y: 0 },
          data: {
            kind: 'voiceRead',
            title: '声音朗读',
            provider: 'bailian',
            modelId: BAILIAN_SPEECH_MODEL_ID,
            voiceId: 'voice-1',
            userPrompt: '{{start.input}}',
            rate: 1,
            volume: 50,
            pitch: 0,
            style: 'default',
            bassBoost: false,
            format: 'wav',
            sampleRate: 24000,
          },
        },
        graph.nodes[1],
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'read' },
        { id: 'e2', source: 'read', target: 'end' },
      ],
    };
    const parsed = parseWorkflowGraph(input);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.graph.nodes.some((node) => node.data.kind === 'voiceRead')).toBe(true);
  });

  it('旧图没有音调和输出字段时用默认值', () => {
    const graph = startEndGraph([{ key: 'input', name: '提示词', required: true }]);
    const input: unknown = {
      nodes: [
        graph.nodes[0],
        {
          id: 'read',
          type: 'workflow',
          position: { x: 1, y: 0 },
          data: {
            kind: 'voiceRead',
            title: '声音朗读',
            provider: 'bailian',
            modelId: BAILIAN_SPEECH_MODEL_ID,
            voiceId: 'voice-1',
            userPrompt: '{{start.input}}',
            rate: 1,
            volume: 50,
          },
        },
        graph.nodes[1],
      ],
      edges: [
        { id: 'e1', source: 'start', target: 'read' },
        { id: 'e2', source: 'read', target: 'end' },
      ],
    };
    const parsed = parseWorkflowGraph(input);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const voice = parsed.graph.nodes.find((node) => node.data.kind === 'voiceRead');
    expect(voice?.data).toMatchObject({
      pitch: 0,
      style: 'default',
      bassBoost: false,
      format: 'wav',
      sampleRate: 44100,
    });
  });
});
