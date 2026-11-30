import { describe, expect, it } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import {
  createConditionNode,
  createConfirmNode,
  createLlmNode,
  createVoiceReadNode,
} from './create-node';

describe('createLlmNode', () => {
  it('默认使用 deepseek，模型留空，并打开定位和联网', () => {
    const node = createLlmNode({ x: 10, y: 20 });
    expect(node.id).toMatch(/^llm_[0-9a-f]{8}$/);
    expect(node).toMatchObject({
      type: 'workflow',
      position: { x: 10, y: 20 },
      data: {
        kind: 'llm',
        title: '大模型',
        provider: 'deepseek',
        modelId: '',
        systemPrompt: '',
        userPrompt: '',
        useLocation: true,
        webSearch: true,
        wordCount: true,
      },
    });
  });

  it('可以指定供应商，连续两次 id 不同', () => {
    const first = createLlmNode({ x: 0, y: 0 }, 'ark');
    const second = createLlmNode({ x: 1, y: 2 }, 'zhipu');
    expect(first.data.kind === 'llm' && first.data.provider).toBe('ark');
    expect(second.data.kind === 'llm' && second.data.provider).toBe('zhipu');
    expect(second.position).toEqual({ x: 1, y: 2 });
    expect(first.id).not.toBe(second.id);
  });
});

describe('createConfirmNode', () => {
  it('默认是从列表里选一项', () => {
    const node = createConfirmNode({ x: 3, y: 4 });
    expect(node.id).toMatch(/^confirm_[0-9a-f]{8}$/);
    expect(node).toMatchObject({
      type: 'workflow',
      position: { x: 3, y: 4 },
      data: { kind: 'confirm', title: '确认', mode: 'choice' },
    });
  });
});

describe('createVoiceReadNode', () => {
  it('默认百炼和固定模型，音色留空', () => {
    const node = createVoiceReadNode({ x: 5, y: 6 });
    expect(node.id).toMatch(/^voice_[0-9a-f]{8}$/);
    expect(node).toMatchObject({
      type: 'workflow',
      position: { x: 5, y: 6 },
      data: {
        kind: 'voiceRead',
        title: '声音朗读',
        provider: 'bailian',
        modelId: BAILIAN_SPEECH_MODEL_ID,
        voiceId: '',
        userPrompt: '',
        rate: 1,
        volume: 50,
        pitch: 0,
        style: 'default',
        bassBoost: false,
        format: 'wav',
        sampleRate: 24000,
      },
    });
  });
});

describe('createConditionNode', () => {
  it('默认带一条等于分支', () => {
    const node = createConditionNode({ x: 8, y: 9 });
    expect(node.id).toMatch(/^condition_[0-9a-f]{8}$/);
    expect(node.position).toEqual({ x: 8, y: 9 });
    expect(node.data.kind).toBe('condition');
    if (node.data.kind !== 'condition') return;
    expect(node.data.title).toBe('条件');
    expect(node.data.cases).toHaveLength(1);
    expect(node.data.cases[0]).toMatchObject({
      sourceNodeId: '',
      sourceField: '',
      operator: 'eq',
      value: '',
    });
    expect(node.data.cases[0]?.id).toMatch(/^case_[0-9a-f]{8}$/);
  });
});
