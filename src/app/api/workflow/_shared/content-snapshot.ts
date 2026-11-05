import type { WorkflowGraph, WorkflowNode, WorkflowViewport } from './types';

export const DEFAULT_WORKFLOW_VIEWPORT: WorkflowViewport = { x: 0, y: 0, zoom: 1 };

/** 未选中不写入字段，避免和旧图比出假差异。 */
function nodesForSnapshot(nodes: WorkflowNode[]): WorkflowNode[] {
  return nodes.map((node) => {
    if (node.selected === true) return { ...node, selected: true };
    if (node.selected === undefined) return node;
    const rest = { ...node };
    delete rest.selected;
    return rest;
  });
}

/**
 * 用来判断两次画布内容是否相同。
 * 缺省视口、横向排布、可编辑、未选中要和显式默认值相同，否则旧图每次打开都会被当成有更新。
 */
export function workflowContentSnapshot(name: string, graph: WorkflowGraph): string {
  return JSON.stringify({
    name: name.trim(),
    nodes: nodesForSnapshot(graph.nodes),
    edges: graph.edges,
    direction: graph.direction ?? 'horizontal',
    viewport: graph.viewport ?? DEFAULT_WORKFLOW_VIEWPORT,
    interactive: graph.interactive !== false,
  });
}

/** 名称、节点、选中、连线、排布、视口或锁定有任一变化即视为不同。 */
export function sameWorkflowContent(
  name: string,
  graph: WorkflowGraph,
  otherName: string,
  other: WorkflowGraph,
): boolean {
  return workflowContentSnapshot(name, graph) === workflowContentSnapshot(otherName, other);
}
