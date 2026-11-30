import { describe, expect, it } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import { LLM_OUTPUT_FIELD, VOICE_READ_AUDIO_FIELD, VOICE_READ_VOICE_FIELD } from './constants';
import type { WorkflowGraph, WorkflowNode } from './types';
import { listUpstreamFields } from './upstream';

function node(id: string, data: WorkflowNode['data']): WorkflowNode {
  return { id, type: 'workflow', position: { x: 0, y: 0 }, data };
}

const start = node('start', {
  kind: 'start',
  title: '开始',
  variables: [
    { key: 'topic', name: '主题', required: true },
    { key: 'tone', name: '语气', required: false },
  ],
});

const llm = node('llm', {
  kind: 'llm',
  title: '大模型',
  provider: 'deepseek',
  modelId: 'm',
  systemPrompt: '',
  userPrompt: '',
  useLocation: false,
  webSearch: false,
  wordCount: false,
});

const confirm = node('confirm', { kind: 'confirm', title: '确认', mode: 'text' });

function graph(nodes: WorkflowNode[], edges: WorkflowGraph['edges']): WorkflowGraph {
  return { nodes, edges };
}

describe('listUpstreamFields', () => {
  it('没有入边时返回空列表', () => {
    expect(listUpstreamFields(graph([start], []), 'start')).toEqual([]);
    expect(listUpstreamFields(graph([llm], []), 'missing')).toEqual([]);
  });

  it('沿入边带出开始变量、大模型和确认的正文字段', () => {
    const current = graph(
      [start, llm, confirm],
      [
        { id: 'e1', source: 'start', target: 'llm' },
        { id: 'e2', source: 'llm', target: 'confirm' },
      ],
    );

    expect(listUpstreamFields(current, 'confirm')).toEqual([
      { nodeId: 'llm', nodeTitle: '大模型', field: LLM_OUTPUT_FIELD, fieldLabel: '文本' },
      { nodeId: 'start', nodeTitle: '开始', field: 'topic', fieldLabel: '主题' },
      { nodeId: 'start', nodeTitle: '开始', field: 'tone', fieldLabel: '语气' },
    ]);
  });

  it('声音朗读带出音频和音色', () => {
    const voice = node('read', {
      kind: 'voiceRead',
      title: '声音朗读',
      provider: 'bailian',
      modelId: BAILIAN_SPEECH_MODEL_ID,
      voiceId: 'v1',
      userPrompt: '',
      rate: 1,
      volume: 50,
      pitch: 0,
      style: 'default',
      bassBoost: false,
      format: 'wav',
      sampleRate: 24000,
    });
    const current = graph([start, voice], [{ id: 'e1', source: 'start', target: 'read' }]);
    expect(listUpstreamFields(current, 'read')).toEqual([
      { nodeId: 'start', nodeTitle: '开始', field: 'topic', fieldLabel: '主题' },
      { nodeId: 'start', nodeTitle: '开始', field: 'tone', fieldLabel: '语气' },
    ]);
    const end = node('end', { kind: 'end', title: '结束', outputs: [] });
    expect(
      listUpstreamFields(
        graph(
          [start, voice, end],
          [
            { id: 'e1', source: 'start', target: 'read' },
            { id: 'e2', source: 'read', target: 'end' },
          ],
        ),
        'end',
      ),
    ).toEqual([
      { nodeId: 'read', nodeTitle: '声音朗读', field: VOICE_READ_AUDIO_FIELD, fieldLabel: '音频' },
      { nodeId: 'read', nodeTitle: '声音朗读', field: VOICE_READ_VOICE_FIELD, fieldLabel: '音色' },
      { nodeId: 'start', nodeTitle: '开始', field: 'topic', fieldLabel: '主题' },
      { nodeId: 'start', nodeTitle: '开始', field: 'tone', fieldLabel: '语气' },
    ]);
  });

  it('条件节点自己没有输出字段，但仍继续往上游找', () => {
    const condition = node('condition', {
      kind: 'condition',
      title: '条件',
      cases: [
        { id: 'case-1', sourceNodeId: 'start', sourceField: 'topic', operator: 'eq', value: '茶' },
      ],
    });
    const current = graph(
      [start, condition, llm],
      [
        { id: 'e1', source: 'start', target: 'condition' },
        { id: 'e2', source: 'condition', target: 'llm' },
      ],
    );

    expect(listUpstreamFields(current, 'llm')).toEqual([
      { nodeId: 'start', nodeTitle: '开始', field: 'topic', fieldLabel: '主题' },
      { nodeId: 'start', nodeTitle: '开始', field: 'tone', fieldLabel: '语气' },
    ]);
  });

  it('断开的来源节点被跳过，环也不会死循环', () => {
    const other = node('other', {
      kind: 'llm',
      title: '另一模型',
      provider: 'ark',
      modelId: 'm',
      systemPrompt: '',
      userPrompt: '',
      useLocation: false,
      webSearch: false,
      wordCount: false,
    });
    expect(
      listUpstreamFields(graph([llm], [{ id: 'e-missing', source: 'gone', target: 'llm' }]), 'llm'),
    ).toEqual([]);

    expect(
      listUpstreamFields(
        graph(
          [llm, other],
          [
            { id: 'e-ab', source: 'other', target: 'llm' },
            { id: 'e-ba', source: 'llm', target: 'other' },
          ],
        ),
        'llm',
      ),
    ).toEqual([
      { nodeId: 'other', nodeTitle: '另一模型', field: LLM_OUTPUT_FIELD, fieldLabel: '文本' },
    ]);
  });
});
