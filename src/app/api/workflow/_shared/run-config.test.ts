import { describe, expect, it } from 'vitest';
import { BAILIAN_SPEECH_MODEL_ID } from '@/app/api/voices/_shared/constants';
import {
  EMPTY_MODEL_MESSAGE,
  EMPTY_SPEECH_TEXT_MESSAGE,
  EMPTY_USER_PROMPT_MESSAGE,
  EMPTY_VOICE_MESSAGE,
} from './constants';
import { findRunConfigIssue } from './run-config';
import type { VoiceReadNodeData, WorkflowNodeData } from './types';

function node(id: string, data: WorkflowNodeData) {
  return { id, data };
}

const start = node('start', {
  kind: 'start',
  title: '开始',
  variables: [{ key: 'input', name: '提示词', required: true }],
});

const llm = {
  kind: 'llm' as const,
  title: '大模型',
  provider: 'deepseek' as const,
  modelId: 'deepseek-flash',
  systemPrompt: '',
  userPrompt: '你好',
  useLocation: true,
  webSearch: true,
  wordCount: true,
};

const main = [{ source: 'start', target: 'llm' }];

describe('findRunConfigIssue', () => {
  it('模型和用户提示词都有内容时可以运行', () => {
    expect(findRunConfigIssue([start, node('llm', llm)], main)).toBeNull();
  });

  it('先指出没填的模型', () => {
    expect(
      findRunConfigIssue([start, node('llm', { ...llm, modelId: '  ', userPrompt: '' })], main),
    ).toEqual({
      nodeId: 'llm',
      message: EMPTY_MODEL_MESSAGE,
    });
  });

  it('模型已填时再指出空的用户提示词', () => {
    expect(findRunConfigIssue([start, node('llm', { ...llm, userPrompt: ' \n' })], main)).toEqual({
      nodeId: 'llm',
      message: EMPTY_USER_PROMPT_MESSAGE,
    });
  });

  it('没连上的空模型不拦截', () => {
    expect(
      findRunConfigIssue(
        [start, node('llm', llm), node('extra', { ...llm, modelId: '', userPrompt: '' })],
        main,
      ),
    ).toBeNull();
  });

  it('条件另一侧的空模型仍拦截', () => {
    const condition = node('condition', { kind: 'condition', title: '条件', cases: [] });
    const edges = [
      { source: 'start', target: 'condition' },
      { source: 'condition', target: 'llm' },
      { source: 'condition', target: 'other' },
    ];
    expect(
      findRunConfigIssue(
        [
          start,
          condition,
          node('llm', llm),
          node('other', { ...llm, modelId: '', userPrompt: '还有' }),
        ],
        edges,
      ),
    ).toEqual({ nodeId: 'other', message: EMPTY_MODEL_MESSAGE });
  });

  it('声音朗读没选音色或没写文本时拦截', () => {
    const voice: VoiceReadNodeData = {
      kind: 'voiceRead' as const,
      title: '声音朗读',
      provider: 'bailian' as const,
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
    };
    const edges = [{ source: 'start', target: 'read' }];
    expect(findRunConfigIssue([start, node('read', voice)], edges)).toEqual({
      nodeId: 'read',
      message: EMPTY_VOICE_MESSAGE,
    });
    expect(findRunConfigIssue([start, node('read', { ...voice, voiceId: 'v1' })], edges)).toEqual({
      nodeId: 'read',
      message: EMPTY_SPEECH_TEXT_MESSAGE,
    });
    expect(
      findRunConfigIssue(
        [start, node('read', { ...voice, voiceId: 'v1', userPrompt: '{{start.input}}' })],
        edges,
      ),
    ).toBeNull();
  });
});
