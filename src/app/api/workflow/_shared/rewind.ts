import type { NodeOutputMap, WorkflowGraph } from './types';

/** 从某个节点出发，沿出边能到达的节点，包含它自己。 */
export function reachableFrom(graph: WorkflowGraph, nodeId: string): Set<string> {
  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge.target);
    outgoing.set(edge.source, list);
  }
  const seen = new Set<string>();
  const stack = [nodeId];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    for (const next of outgoing.get(id) ?? []) stack.push(next);
  }
  return seen;
}

/**
 * 从确认节点重选时，丢掉该节点和它下游已经写过的结果。
 * 上游保留，执行时才会从这次选择重新往下跑。
 */
export function outputsBeforeNode(
  graph: WorkflowGraph,
  outputs: NodeOutputMap,
  nodeId: string,
): NodeOutputMap {
  const drop = reachableFrom(graph, nodeId);
  const kept: NodeOutputMap = {};
  for (const [id, value] of Object.entries(outputs)) {
    if (!drop.has(id)) kept[id] = value;
  }
  return kept;
}
