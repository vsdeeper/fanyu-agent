import { describe, expect, it } from 'vitest';
import { DUPLICATE_OUTPUT_NAME_MESSAGE, EMPTY_OUTPUT_NAME_MESSAGE } from './constants';
import { findEndOutputNameIssue, findEndOutputNameIssueInGraph } from './output-name';

describe('findEndOutputNameIssue', () => {
  it('去掉空白后非空且不重复时通过', () => {
    expect(findEndOutputNameIssue([])).toBeNull();
    expect(findEndOutputNameIssue([{ name: '结果' }, { name: ' 摘要 ' }])).toBeNull();
  });

  it('空名、非字符串和重复名分别指出问题', () => {
    expect(findEndOutputNameIssue([{ name: '   ' }])).toBe(EMPTY_OUTPUT_NAME_MESSAGE);
    expect(findEndOutputNameIssue([null])).toBe(EMPTY_OUTPUT_NAME_MESSAGE);
    expect(findEndOutputNameIssue([{ name: 1 }])).toBe(EMPTY_OUTPUT_NAME_MESSAGE);
    expect(findEndOutputNameIssue([{ title: '结果' }])).toBe(EMPTY_OUTPUT_NAME_MESSAGE);
    expect(findEndOutputNameIssue([{ name: '结果' }, { name: ' 结果 ' }])).toBe(
      DUPLICATE_OUTPUT_NAME_MESSAGE,
    );
  });
});

describe('findEndOutputNameIssueInGraph', () => {
  it('没有节点或结束节点没有输出数组时不报', () => {
    expect(findEndOutputNameIssueInGraph(null)).toBeNull();
    expect(findEndOutputNameIssueInGraph({})).toBeNull();
    expect(findEndOutputNameIssueInGraph({ nodes: 'bad' })).toBeNull();
    expect(
      findEndOutputNameIssueInGraph({
        nodes: [null, { data: null }, { data: { kind: 'llm' } }, { data: { kind: 'end' } }],
      }),
    ).toBeNull();
  });

  it('只检查结束节点，返回第一处输出名问题', () => {
    expect(
      findEndOutputNameIssueInGraph({
        nodes: [
          { data: { kind: 'llm', outputs: [{ name: '' }] } },
          { data: { kind: 'end', outputs: [{ name: '结果' }] } },
        ],
      }),
    ).toBeNull();
    expect(
      findEndOutputNameIssueInGraph({
        nodes: [
          { data: { kind: 'end', outputs: [{ name: '' }] } },
          { data: { kind: 'end', outputs: [{ name: '结果' }, { name: '结果' }] } },
        ],
      }),
    ).toBe(EMPTY_OUTPUT_NAME_MESSAGE);
    expect(
      findEndOutputNameIssueInGraph({
        nodes: [{ data: { kind: 'end', outputs: [{ name: '结果' }, { name: '结果' }] } }],
      }),
    ).toBe(DUPLICATE_OUTPUT_NAME_MESSAGE);
  });
});
