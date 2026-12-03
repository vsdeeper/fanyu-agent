import { describe, expect, it } from 'vitest';
import { resolveSpeechVariableText } from './resolve-variable-text';

describe('resolveSpeechVariableText', () => {
  it('开始变量取运行区输入', () => {
    expect(resolveSpeechVariableText('start.topic', 'start', { topic: '春日茶会' }, [])).toBe(
      '春日茶会',
    );
  });

  it('大模型取正文并去掉选项 JSON', () => {
    const text = [
      '调研正文',
      '```json',
      '{"options":[{"id":"1","title":"题","summary":"要","detail":"详"}]}',
      '```',
    ].join('\n');
    expect(
      resolveSpeechVariableText('llm.text', 'start', {}, [
        { nodeId: 'llm', text, outputs: { text } },
      ]),
    ).toBe('调研正文');
  });

  it('没有产出时返回空串', () => {
    expect(resolveSpeechVariableText('llm.text', 'start', {}, [])).toBe('');
    expect(resolveSpeechVariableText('start.topic', 'start', {}, [])).toBe('');
  });
});
