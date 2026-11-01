import { describe, expect, it } from 'vitest';
import { foldedLlmIds, type EndOutputRef } from './utils';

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
