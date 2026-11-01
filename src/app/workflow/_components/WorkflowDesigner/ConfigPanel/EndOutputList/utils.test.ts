import { describe, expect, it } from 'vitest';
import { nextOutputName, replaceEndOutput } from './utils';

describe('nextOutputName', () => {
  it('从 output1 起跳过已经占用的名字', () => {
    expect(nextOutputName([])).toBe('output1');
    expect(nextOutputName([{ name: 'output2' }])).toBe('output1');
    expect(nextOutputName([{ name: ' output1 ' }, { name: 'output2' }])).toBe('output3');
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
