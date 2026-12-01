import { describe, expect, it } from 'vitest';
import { nextOutputName, replaceEndOutput } from './utils';

describe('nextOutputName', () => {
  it('默认成果，被占用时从成果2 起跳过已有名字', () => {
    expect(nextOutputName([])).toBe('成果');
    expect(nextOutputName([{ name: '成果2' }])).toBe('成果');
    expect(nextOutputName([{ name: ' 成果 ' }, { name: '成果2' }])).toBe('成果3');
  });
});

describe('replaceEndOutput', () => {
  const items = [
    { name: 'result', source: { sourceNodeId: 'llm', sourceField: 'text' } },
    { name: 'output2', source: { sourceNodeId: '', sourceField: '' } },
  ];

  it('只改指定一组的输出名', () => {
    expect(replaceEndOutput(items, 1, { name: 'summary' })[1]?.name).toBe('summary');
    expect(replaceEndOutput(items, 1, { name: 'summary' })[0]).toEqual(items[0]);
  });
});
