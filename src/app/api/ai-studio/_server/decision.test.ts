import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  CONFIRM_CHOICE_REQUIRED_MESSAGE,
  CONFIRM_NODE_CHANGED_MESSAGE,
  CONFIRM_NO_CHOICES_MESSAGE,
  CONFIRM_TEXT_REQUIRED_MESSAGE,
  RUN_NOT_PAUSED_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import type { NodeOutputMap, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import type { AiStudioTaskStatus } from '@/app/api/ai-studio/_shared/types';
import { readTaskPause, resolveStudioDecision } from './decision';

const CHOICE_JSON = JSON.stringify({
  options: [
    { id: 'a', title: '甲', detail: '说明甲' },
    { id: 'b', title: '乙', detail: '说明乙' },
  ],
});

const CHOICE_TEXT = ['方向', '```json', CHOICE_JSON, '```'].join('\n');

function graph(): WorkflowGraph {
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
        id: 'confirm-text',
        type: 'workflow',
        position: { x: 2, y: 0 },
        data: { kind: 'confirm', title: '确认正文', mode: 'text' },
      },
      {
        id: 'confirm-choice',
        type: 'workflow',
        position: { x: 2, y: 80 },
        data: { kind: 'confirm', title: '确认选项', mode: 'choice' },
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
      { id: 'e-llm-text', source: 'llm', target: 'confirm-text' },
      { id: 'e-llm-choice', source: 'llm', target: 'confirm-choice' },
    ],
  };
}

function task(
  status: AiStudioTaskStatus,
  patch: { pausedNodeId?: string | null; nodeOutputs?: NodeOutputMap } = {},
) {
  return {
    status,
    pausedNodeId: patch.pausedNodeId ?? null,
    nodeOutputs: patch.nodeOutputs ?? {},
  };
}

describe('resolveStudioDecision', () => {
  it('确认节点不存在或不是确认节点时拒绝', () => {
    const current = graph();
    expect(
      resolveStudioDecision(current, task('paused', { pausedNodeId: 'missing' }), {
        nodeId: 'missing',
        text: '正文',
      }),
    ).toEqual({ ok: false, message: CONFIRM_NODE_CHANGED_MESSAGE });
    expect(
      resolveStudioDecision(current, task('paused', { pausedNodeId: 'llm' }), {
        nodeId: 'llm',
        text: '正文',
      }),
    ).toEqual({ ok: false, message: CONFIRM_NODE_CHANGED_MESSAGE });
  });

  it('没停在该节点、也没有可重选的产出时拒绝', () => {
    const current = graph();
    expect(
      resolveStudioDecision(current, task('idle'), { nodeId: 'confirm-text', text: '正文' }),
    ).toEqual({ ok: false, message: RUN_NOT_PAUSED_MESSAGE });
    expect(
      resolveStudioDecision(
        current,
        task('failed', { nodeOutputs: { 'confirm-text': { text: '旧' } } }),
        { nodeId: 'confirm-text', text: '正文' },
      ),
    ).toEqual({ ok: false, message: RUN_NOT_PAUSED_MESSAGE });
    expect(
      resolveStudioDecision(current, task('paused', { pausedNodeId: 'confirm-choice' }), {
        nodeId: 'confirm-text',
        text: '正文',
      }),
    ).toEqual({ ok: false, message: RUN_NOT_PAUSED_MESSAGE });
  });

  it('正停在正文确认节点时收下去掉空白后的正文', () => {
    const result = resolveStudioDecision(
      graph(),
      task('paused', { pausedNodeId: 'confirm-text' }),
      { nodeId: 'confirm-text', text: '  就这个  ' },
    );
    expect(result).toEqual({ ok: true, text: '就这个' });
  });

  it('正文确认没有内容时要求填写', () => {
    expect(
      resolveStudioDecision(graph(), task('paused', { pausedNodeId: 'confirm-text' }), {
        nodeId: 'confirm-text',
        text: '   ',
      }),
    ).toEqual({ ok: false, message: CONFIRM_TEXT_REQUIRED_MESSAGE });
  });

  it('已经做过的确认可以在完成或停止后重选', () => {
    const current = graph();
    const outputs = { 'confirm-text': { text: '上次' } };
    expect(
      resolveStudioDecision(current, task('done', { nodeOutputs: outputs }), {
        nodeId: 'confirm-text',
        text: '重选',
      }),
    ).toEqual({ ok: true, text: '重选' });
    expect(
      resolveStudioDecision(current, task('stopped', { nodeOutputs: outputs }), {
        nodeId: 'confirm-text',
        text: '重选',
      }),
    ).toEqual({ ok: true, text: '重选' });
  });

  it('暂停在别的节点时，仍可重选已经有产出的确认', () => {
    const result = resolveStudioDecision(
      graph(),
      task('paused', {
        pausedNodeId: 'confirm-choice',
        nodeOutputs: { 'confirm-text': { text: '上次' } },
      }),
      { nodeId: 'confirm-text', text: '改一版' },
    );
    expect(result).toEqual({ ok: true, text: '改一版' });
  });

  it('选择模式没有可选项、没点中或正文为空时拒绝', () => {
    const current = graph();
    const paused = task('paused', {
      pausedNodeId: 'confirm-choice',
      nodeOutputs: { llm: { text: CHOICE_TEXT, optionsJson: CHOICE_JSON } },
    });
    expect(
      resolveStudioDecision(
        current,
        task('paused', {
          pausedNodeId: 'confirm-choice',
          nodeOutputs: { llm: { text: '只有正文' } },
        }),
        { nodeId: 'confirm-choice', text: '甲', optionId: 'a' },
      ),
    ).toEqual({ ok: false, message: CONFIRM_NO_CHOICES_MESSAGE });
    expect(
      resolveStudioDecision(current, paused, {
        nodeId: 'confirm-choice',
        text: '甲',
        optionId: 'missing',
      }),
    ).toEqual({ ok: false, message: CONFIRM_CHOICE_REQUIRED_MESSAGE });
    expect(
      resolveStudioDecision(current, paused, {
        nodeId: 'confirm-choice',
        text: '  ',
        optionId: 'a',
      }),
    ).toEqual({ ok: false, message: CONFIRM_TEXT_REQUIRED_MESSAGE });
  });

  it('选择模式点中后返回用户提交的正文', () => {
    const result = resolveStudioDecision(
      graph(),
      task('paused', {
        pausedNodeId: 'confirm-choice',
        nodeOutputs: { llm: { text: CHOICE_TEXT, optionsJson: CHOICE_JSON } },
      }),
      { nodeId: 'confirm-choice', text: '  用户改过  ', optionId: 'a' },
    );
    expect(result).toEqual({ ok: true, text: '用户改过' });
  });
});

describe('readTaskPause', () => {
  it('不在暂停，或暂停点已经不是确认节点时没有卡片', () => {
    const current = graph();
    expect(readTaskPause(current, task('done', { pausedNodeId: 'confirm-text' }))).toBeNull();
    expect(readTaskPause(current, task('paused'))).toBeNull();
    expect(readTaskPause(current, task('paused', { pausedNodeId: 'llm' }))).toBeNull();
  });

  it('正文模式带回上游预览，选项为空', () => {
    expect(
      readTaskPause(
        graph(),
        task('paused', {
          pausedNodeId: 'confirm-text',
          nodeOutputs: { llm: { text: '预览正文' } },
        }),
      ),
    ).toEqual({
      nodeId: 'confirm-text',
      mode: 'text',
      preview: '预览正文',
      choices: [],
    });
  });

  it('选择模式优先读 optionsJson，没有时再从正文解析', () => {
    const current = graph();
    expect(
      readTaskPause(
        current,
        task('paused', {
          pausedNodeId: 'confirm-choice',
          nodeOutputs: {
            llm: {
              text: '预览正文',
              optionsJson: JSON.stringify({
                options: [{ id: 'a', title: '甲', detail: '说明甲' }],
              }),
            },
          },
        }),
      ),
    ).toEqual({
      nodeId: 'confirm-choice',
      mode: 'choice',
      preview: '预览正文',
      choices: [{ id: 'a', title: '甲', summary: '', detail: '说明甲' }],
    });

    const fromText = readTaskPause(
      current,
      task('paused', {
        pausedNodeId: 'confirm-choice',
        nodeOutputs: { llm: { text: CHOICE_TEXT } },
      }),
    );
    expect(fromText?.preview).toBe(CHOICE_TEXT);
    expect(fromText?.choices.map((item) => item.id)).toEqual(['a', 'b']);
  });
});
