import { describe, expect, it } from 'vitest';
import { entriesFromOutputs, foldedLlmIds, type EndOutputRef } from './utils';

const endOutputs: EndOutputRef[] = [
  { endNodeId: 'end', sourceNodeId: 'llm', sourceField: 'text' },
  { endNodeId: 'end', sourceNodeId: 'start', sourceField: 'input' },
];

const kinds = {
  start: 'start',
  llm: 'llm',
  llm2: 'llm',
  end: 'end',
} as const;

describe('entriesFromOutputs', () => {
  it('大模型和确认把正文放进 text，其余节点用 outputs', () => {
    const entries = entriesFromOutputs(
      {
        start: { input: '题目' },
        llm: { text: '调研' },
        confirm: { text: '选定' },
        condition: { branch: 'else' },
        end: { result: '成稿' },
      },
      {
        start: 'start',
        llm: 'llm',
        confirm: 'confirm',
        condition: 'condition',
        end: 'end',
      },
    );
    expect(entries).toEqual([
      { nodeId: 'start', status: 'done', text: '', outputs: { input: '题目' } },
      { nodeId: 'llm', status: 'done', text: '调研' },
      { nodeId: 'confirm', status: 'done', text: '选定' },
      { nodeId: 'condition', status: 'done', text: '', outputs: { branch: 'else' } },
      { nodeId: 'end', status: 'done', text: '', outputs: { result: '成稿' } },
    ]);
  });

  it('图里已经删掉的节点不再出现', () => {
    const entries = entriesFromOutputs(
      { gone: { text: '旧' }, llm: { text: '留' } },
      { llm: 'llm' },
    );
    expect(entries.map((entry) => entry.nodeId)).toEqual(['llm']);
  });
});

describe('foldedLlmIds', () => {
  it('结束未完成时保留大模型正文', () => {
    const folded = foldedLlmIds(
      [
        { nodeId: 'llm', status: 'done' },
        { nodeId: 'end', status: 'running' },
      ],
      kinds,
      endOutputs,
    );
    expect(folded.has('llm')).toBe(false);
  });

  it('结束完成后只收起被引用的大模型', () => {
    const folded = foldedLlmIds(
      [
        { nodeId: 'llm', status: 'done' },
        { nodeId: 'llm2', status: 'done' },
        { nodeId: 'end', status: 'done' },
      ],
      kinds,
      endOutputs,
    );
    expect([...folded]).toEqual(['llm']);
  });
});
