import { LLM_OUTPUT_FIELD } from '@/app/api/workflow/_shared/constants';
import { listUpstreamFields } from '@/app/api/workflow/_shared/upstream';
import type {
  WorkflowDirection,
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
  WorkflowNodeData,
  WorkflowViewport,
} from '@/app/api/workflow/_shared/types';
import type { Edge, Node } from '@xyflow/react';

export type FlowNode = Node<WorkflowNodeData, 'workflow'>;

export type UpstreamOption = { value: string; label: string };

/** 把落盘连线变成画布连线。点选区域加宽，细线才点得中。 */
export function toFlowEdge(edge: WorkflowEdge): Edge {
  return {
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    type: 'workflow',
    interactionWidth: 24,
  };
}

/** 把落盘节点变成画布节点。开始和结束不能删除。 */
export function toFlowNode(node: WorkflowNode): FlowNode {
  return {
    id: node.id,
    type: 'workflow',
    position: node.position,
    data: node.data,
    deletable: node.data.kind !== 'start' && node.data.kind !== 'end',
  };
}

/** 用来判断是否改过内容。视口缩放不算修改，避免初次适配画布就显示未保存。方向算进去，否则只改排布时刷新会丢。 */
export function contentSnapshot(name: string, graph: WorkflowGraph): string {
  return JSON.stringify({
    name,
    nodes: graph.nodes,
    edges: graph.edges,
    direction: graph.direction ?? 'horizontal',
  });
}

/** 收成可提交的图，去掉画布运行时字段。 */
export function toStoredGraph(
  nodes: FlowNode[],
  edges: Edge[],
  viewport: WorkflowViewport,
  direction: WorkflowDirection = 'horizontal',
): WorkflowGraph {
  const storedNodes: WorkflowNode[] = nodes.map((node) => ({
    id: node.id,
    type: 'workflow',
    position: { x: node.position.x, y: node.position.y },
    data: node.data,
  }));
  const storedEdges: WorkflowEdge[] = edges.map((edge) => {
    const next: WorkflowEdge = { id: edge.id, source: edge.source, target: edge.target };
    if (edge.sourceHandle) next.sourceHandle = edge.sourceHandle;
    return next;
  });
  return { nodes: storedNodes, edges: storedEdges, viewport, direction };
}

/** 当前节点可选的上游字段。value 是 `节点id.字段`。 */
export function upstreamOptions(graph: WorkflowGraph, nodeId: string): UpstreamOption[] {
  return listUpstreamFields(graph, nodeId).map((field) => ({
    value: `${field.nodeId}.${field.field}`,
    label:
      field.field === LLM_OUTPUT_FIELD
        ? `${field.nodeTitle} / 文本`
        : `${field.nodeTitle} / ${field.field}`,
  }));
}

export function splitFieldRef(value: string): { sourceNodeId: string; sourceField: string } {
  const index = value.indexOf('.');
  if (index <= 0) return { sourceNodeId: '', sourceField: '' };
  return { sourceNodeId: value.slice(0, index), sourceField: value.slice(index + 1) };
}

export function joinFieldRef(nodeId: string, field: string): string {
  if (!nodeId || !field) return '';
  return `${nodeId}.${field}`;
}
