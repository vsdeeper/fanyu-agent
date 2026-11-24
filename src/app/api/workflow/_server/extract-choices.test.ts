import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const generateText = vi.hoisted(() => vi.fn());

vi.mock('ai', async () => {
  const actual = await vi.importActual<typeof import('ai')>('ai');
  return { ...actual, generateText };
});

import { NoObjectGeneratedError } from 'ai';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import { WorkflowAbortedError } from '../_shared/execute';
import { choiceSchema, extractWorkflowChoices } from './extract-choices';

const model = { modelId: 'deepseek-v4' } as LanguageModel;
const providerOptions = { openai: { store: false } };

function objectError(text: string, message = 'No object generated'): NoObjectGeneratedError {
  return new NoObjectGeneratedError({
    message,
    text,
    response: { id: 'r', timestamp: new Date(), modelId: 'm' },
    usage: {
      inputTokens: 1,
      outputTokens: 1,
      totalTokens: 2,
      inputTokenDetails: { noCacheTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 },
      outputTokenDetails: { textTokens: 1, reasoningTokens: 0 },
    },
    finishReason: 'stop',
  });
}

beforeEach(() => {
  generateText.mockReset();
  vi.spyOn(console, 'info').mockImplementation(() => {});
});

describe('choiceSchema', () => {
  it('每个对象的 required 覆盖全部属性，避免供应商拒绝可选字段', () => {
    const json = z.toJSONSchema(choiceSchema) as {
      properties: Record<string, unknown>;
      required?: string[];
    };
    expect(json.required).toEqual(Object.keys(json.properties));
    const item = (
      json.properties.options as {
        items: { properties: Record<string, unknown>; required?: string[] };
      }
    ).items;
    expect(item.required).toEqual(Object.keys(item.properties));
  });
});

describe('extractWorkflowChoices', () => {
  it('采纳结构化结果，并去掉空项和重复 id', async () => {
    generateText.mockResolvedValue({
      output: {
        options: [
          { id: '1', title: '甲', summary: '短', detail: '详' },
          { id: '1', title: '重复', summary: '', detail: '不要' },
          { id: ' ', title: '空', summary: '', detail: '不要' },
        ],
      },
    });
    await expect(
      extractWorkflowChoices({ model, providerOptions, article: '正文' }),
    ).resolves.toEqual([{ id: '1', title: '甲', summary: '短', detail: '详' }]);
    expect(generateText).toHaveBeenCalledTimes(1);
    expect(generateText.mock.calls[0]?.[0]).toMatchObject({
      prompt: '正文',
      providerOptions,
    });
  });

  it('数字 id 和缺字段的相邻项按条收下，不再整组丢掉', async () => {
    generateText.mockRejectedValue(
      objectError('{"options":[{"id":1,"title":"甲","detail":"详"},{"id":"2","title":"乙"}]}'),
    );
    await expect(
      extractWorkflowChoices({ model, providerOptions, article: '正文' }),
    ).resolves.toEqual([{ id: '1', title: '甲', summary: '', detail: '详' }]);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it('NoObjectGeneratedError 经 jsonrepair 后能过，不再要第二次', async () => {
    generateText.mockRejectedValue(
      objectError(
        '```json\n{"options":[{"id":"1","title":"甲","summary":"短","detail":"详",}]}\n```',
      ),
    );
    await expect(
      extractWorkflowChoices({ model, providerOptions, article: '正文' }),
    ).resolves.toEqual([{ id: '1', title: '甲', summary: '短', detail: '详' }]);
    expect(generateText).toHaveBeenCalledTimes(1);
  });

  it('第一次修不好时带上错误再要一次', async () => {
    generateText
      .mockRejectedValueOnce(objectError('not json', 'schema mismatch'))
      .mockResolvedValueOnce({
        output: { options: [{ id: '2', title: '乙', summary: '短', detail: '详' }] },
      });
    await expect(
      extractWorkflowChoices({ model, providerOptions, article: '正文' }),
    ).resolves.toEqual([{ id: '2', title: '乙', summary: '短', detail: '详' }]);
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(String(generateText.mock.calls[1]?.[0]?.instructions)).toContain('schema mismatch');
  });

  it('第二次仍失败则返回空数组，且不抛给任务', async () => {
    generateText.mockRejectedValue(objectError('still bad'));
    await expect(
      extractWorkflowChoices({ model, providerOptions, article: '正文' }),
    ).resolves.toEqual([]);
    expect(generateText).toHaveBeenCalledTimes(2);
  });

  it('正文为空时不调用模型', async () => {
    await expect(
      extractWorkflowChoices({ model, providerOptions, article: '  ' }),
    ).resolves.toEqual([]);
    expect(generateText).not.toHaveBeenCalled();
  });

  it('调用被中止时抛出，不再重试', async () => {
    generateText.mockRejectedValue(new Error('aborted'));
    await expect(
      extractWorkflowChoices({
        model,
        providerOptions,
        article: '正文',
        signal: AbortSignal.abort(),
      }),
    ).rejects.toBeInstanceOf(WorkflowAbortedError);
    expect(generateText).toHaveBeenCalledTimes(1);
  });
});
