import { describe, expect, it } from 'vitest';
import { countTextChars, displayedWordCount, wordCountText } from './word-count';

describe('countTextChars', () => {
  it('去掉空白和换行，标点计入', () => {
    expect(countTextChars('你好 世界\n加油')).toBe(6);
    expect(countTextChars('abc def')).toBe(6);
    expect(countTextChars('你好，世界')).toBe(5);
  });

  it('空字符串和纯空白为 0', () => {
    expect(countTextChars('')).toBe(0);
    expect(countTextChars(' \n\t')).toBe(0);
  });
});

describe('wordCountText', () => {
  it('大模型开启时统计去掉选项 JSON 后的正文', () => {
    const text = [
      '正文',
      '```json',
      '{"options":[{"id":"a","title":"晨起","detail":"脖子"}]}',
      '```',
    ].join('\n');
    expect(
      wordCountText({
        kind: 'llm',
        nodeId: 'llm',
        text,
        flags: { llm: true },
      }),
    ).toBe('正文');
  });

  it('大模型关闭时不统计', () => {
    expect(
      wordCountText({
        kind: 'llm',
        nodeId: 'llm',
        text: '正文',
        flags: { llm: false },
      }),
    ).toBe('');
  });

  it('结束节点只拼接已开启来源的字段正文，不含字段名', () => {
    expect(
      wordCountText({
        kind: 'end',
        nodeId: 'end',
        text: '',
        outputs: { result: '成稿啊', other: '不要算' },
        flags: { llm1: true, llm2: false },
        sources: [
          { name: 'result', sourceNodeId: 'llm1' },
          { name: 'other', sourceNodeId: 'llm2' },
        ],
      }),
    ).toBe('成稿啊');
  });

  it('来源都关闭或没有正文时为空', () => {
    expect(
      wordCountText({
        kind: 'end',
        nodeId: 'end',
        text: '',
        outputs: { result: '成稿' },
        flags: { llm1: false },
        sources: [{ name: 'result', sourceNodeId: 'llm1' }],
      }),
    ).toBe('');
    expect(
      displayedWordCount(
        wordCountText({
          kind: 'end',
          nodeId: 'end',
          text: '',
          outputs: { result: '  \n' },
          flags: { llm1: true },
          sources: [{ name: 'result', sourceNodeId: 'llm1' }],
        }),
      ),
    ).toBeNull();
  });
});

describe('displayedWordCount', () => {
  it('有正文时返回去掉空白后的字数', () => {
    expect(displayedWordCount('你好，世界')).toBe(5);
  });

  it('没有可展示正文时不显示', () => {
    expect(displayedWordCount('')).toBeNull();
    expect(displayedWordCount(' \n\t')).toBeNull();
  });
});
