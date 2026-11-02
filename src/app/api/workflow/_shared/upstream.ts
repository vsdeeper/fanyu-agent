import { LLM_OUTPUT_FIELD } from './constants';
import type { WorkflowGraph } from './types';

export type UpstreamField = {
  nodeId: string;
  nodeTitle: string;
  field: string;
};

/**
 * 列出某个节点沿入边能到达的上游输出字段，供提示词和条件选择。
 * 用访问集挡住编辑过程中尚未保存的环。
 */
export function listUpstreamFields(graph: WorkflowGraph, nodeId: string): UpstreamField[] {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const incoming = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = incoming.get(edge.target) ?? [];
    list.push(edge.source);
    incoming.set(edge.target, list);
  }

  const fields: UpstreamField[] = [];
  const seen = new Set<string>();
  const queue = [...(incoming.get(nodeId) ?? [])];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId || seen.has(currentId) || currentId === nodeId) continue;
    seen.add(currentId);
    const node = byId.get(currentId);
    if (!node) continue;

    if (node.data.kind === 'start') {
      for (const variable of node.data.variables) {
        fields.push({ nodeId: node.id, nodeTitle: node.data.title, field: variable.name });
      }
    } else if (node.data.kind === 'llm' || node.data.kind === 'confirm') {
      fields.push({ nodeId: node.id, nodeTitle: node.data.title, field: LLM_OUTPUT_FIELD });
    }

    for (const sourceId of incoming.get(currentId) ?? []) {
      if (!seen.has(sourceId)) queue.push(sourceId);
    }
  }

  return fields;
}
