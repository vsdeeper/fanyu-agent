import {
  DEFAULT_SPEECH_AUDIO_FORMAT,
  DEFAULT_SPEECH_BASS_BOOST,
  DEFAULT_SPEECH_MODEL_ID,
  DEFAULT_SPEECH_PITCH,
  DEFAULT_SPEECH_PROVIDER,
  DEFAULT_SPEECH_RATE,
  DEFAULT_SPEECH_SAMPLE_RATE,
  DEFAULT_SPEECH_STYLE,
  DEFAULT_SPEECH_VOLUME,
} from '@/app/api/voices/_shared/constants';
import type { ChatProviderId } from '@/lib/model/types';
import type { WorkflowNode } from './types';

function newId(prefix: string): string {
  const rand = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
  return `${prefix}_${rand.replace(/-/g, '').slice(0, 8)}`;
}

/** 在画布上新增一个大模型节点。模型 id 留空，运行前由用户填写。 */
export function createLlmNode(
  position: { x: number; y: number },
  provider: ChatProviderId = 'deepseek',
): WorkflowNode {
  return {
    id: newId('llm'),
    type: 'workflow',
    position,
    data: {
      kind: 'llm',
      title: '大模型',
      provider,
      modelId: '',
      systemPrompt: '',
      userPrompt: '',
      useLocation: true,
      webSearch: true,
      wordCount: true,
    },
  };
}

/** 在画布上新增一个确认节点，默认等用户从列表里选一项。 */
export function createConfirmNode(position: { x: number; y: number }): WorkflowNode {
  return {
    id: newId('confirm'),
    type: 'workflow',
    position,
    data: {
      kind: 'confirm',
      title: '确认',
      mode: 'choice',
    },
  };
}

/** 在画布上新增一个声音朗读节点。音色留空，运行前必须选一条。 */
export function createVoiceReadNode(position: { x: number; y: number }): WorkflowNode {
  return {
    id: newId('voice'),
    type: 'workflow',
    position,
    data: {
      kind: 'voiceRead',
      title: '声音朗读',
      provider: DEFAULT_SPEECH_PROVIDER,
      modelId: DEFAULT_SPEECH_MODEL_ID,
      voiceId: '',
      userPrompt: '',
      rate: DEFAULT_SPEECH_RATE,
      volume: DEFAULT_SPEECH_VOLUME,
      pitch: DEFAULT_SPEECH_PITCH,
      style: DEFAULT_SPEECH_STYLE,
      bassBoost: DEFAULT_SPEECH_BASS_BOOST,
      format: DEFAULT_SPEECH_AUDIO_FORMAT,
      sampleRate: DEFAULT_SPEECH_SAMPLE_RATE,
    },
  };
}

/** 在画布上新增一个条件节点，默认带一条等于分支和否则出边。 */
export function createConditionNode(position: { x: number; y: number }): WorkflowNode {
  return {
    id: newId('condition'),
    type: 'workflow',
    position,
    data: {
      kind: 'condition',
      title: '条件',
      cases: [
        {
          id: newId('case'),
          sourceNodeId: '',
          sourceField: '',
          operator: 'eq',
          value: '',
        },
      ],
    },
  };
}
