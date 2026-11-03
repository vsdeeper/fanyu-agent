import { describe, expect, it } from 'vitest';
import { outputsBeforeNode } from './rewind';
import type { WorkflowGraph } from './types';

const graph: WorkflowGraph = {
  nodes: [],
  edges: [
    { id: 'e1', source: 'llm', target: 'confirm' },
    { id: 'e2', source: 'confirm', target: 'plan' },
    { id: 'e3', source: 'plan', target: 'end' },
  ],
};

describe('outputsBeforeNode', () => {
  it('重选确认节点时丢掉它自己和下游', () => {
    const kept = outputsBeforeNode(
      graph,
      {
        llm: { text: '调研' },
        confirm: { text: '已选' },
        plan: { text: '思路' },
        end: { result: '成稿' },
      },
      'confirm',
    );
    expect(kept).toEqual({ llm: { text: '调研' } });
  });
});
