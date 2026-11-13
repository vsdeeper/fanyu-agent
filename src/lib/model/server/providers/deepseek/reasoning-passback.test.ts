import { describe, expect, it } from 'vitest';
import type { ModelMessage } from 'ai';

import type { DeepSeekRequestBody } from './request-patch';
import {
  applyReasoningPassback,
  encodeReasoningPassback,
  extractReasoningTexts,
} from './reasoning-passback';

describe('extractReasoningTexts', () => {
  it('跳过以当前执行模型开头的 reasoning，并保持其余顺序', () => {
    const messages: ModelMessage[] = [
      { role: 'user', content: '你好' },
      {
        role: 'assistant',
        content: [
          { type: 'reasoning', text: '当前执行模型: deepseek-v4-flash' },
          { type: 'text', text: '正文' },
          { type: 'reasoning', text: '先看约束' },
          { type: 'reasoning', text: '' },
          { type: 'reasoning', text: '再给结论' },
        ],
      },
      { role: 'assistant', content: '纯字符串' },
    ];

    expect(extractReasoningTexts(messages)).toEqual(['先看约束', '再给结论']);
  });
});

describe('encodeReasoningPassback', () => {
  it('空数组原样返回 instructions', () => {
    const instructions = '保持原样';
    expect(encodeReasoningPassback(instructions, [])).toBe(instructions);
    expect(encodeReasoningPassback(instructions, [])).not.toContain('DS_REASONING_PASSBACK');
  });

  it('编码进 instructions 后能被 applyReasoningPassback 解出', () => {
    const instructions = '你是助手';
    const texts = ['先看「约束」', '第二段\n还在'];
    const body: DeepSeekRequestBody = {
      instructions: encodeReasoningPassback(instructions, texts),
      input: [{ role: 'assistant', content: '好的' }],
    };

    expect(applyReasoningPassback(body)).toBe(true);
    expect(body.instructions).toBe(instructions);
    expect(body.input).toEqual([
      {
        type: 'reasoning',
        content: [
          { type: 'reasoning_text', text: '先看「约束」' },
          { type: 'reasoning_text', text: '第二段\n还在' },
        ],
      },
      { role: 'assistant', content: '好的' },
    ]);
  });

  it('载荷不是字符串数组时只剥离标记', () => {
    const payload = Buffer.from(JSON.stringify([1, 2]), 'utf8').toString('base64');
    const body: DeepSeekRequestBody = {
      instructions: `说明\n\n[[DS_REASONING_PASSBACK]]${payload}[[/DS_REASONING_PASSBACK]]`,
      input: [{ role: 'assistant', content: '答' }],
    };

    expect(applyReasoningPassback(body)).toBe(false);
    expect(body.instructions).toBe('说明');
    expect(body.input).toEqual([{ role: 'assistant', content: '答' }]);
  });
});
