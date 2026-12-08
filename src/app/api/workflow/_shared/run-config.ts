import {
  EMPTY_MODEL_MESSAGE,
  EMPTY_SPEECH_TEXT_MESSAGE,
  EMPTY_USER_PROMPT_MESSAGE,
  EMPTY_VOICE_MESSAGE,
} from './constants';
import type { WorkflowNodeData } from './types';

export type RunConfigIssue = {
  nodeId: string;
  message: string;
};

type GraphNode = { id: string; data: WorkflowNodeData };
type GraphEdge = { source: string; target: string };

/**
 * 从开始节点沿出边能走到的节点。
 * 条件的两侧都算进去；画布上没连上的节点不在里面。
 */
function reachableFromStart(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): Set<string> {
  const start = nodes.find((node) => node.data.kind === 'start');
  if (!start) return new Set();

  const outgoing = new Map<string, string[]>();
  for (const edge of edges) {
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge.target);
    outgoing.set(edge.source, list);
  }

  const seen = new Set<string>();
  const queue = [start.id];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    for (const next of outgoing.get(id) ?? []) {
      if (!seen.has(next)) queue.push(next);
    }
  }
  return seen;
}

/**
 * 运行前要补齐的节点配置。
 * 模型和用户提示词可以先保存，点运行时才拦。
 * 只检查从开始节点走得到的大模型和声音朗读，没连上的空节点不挡运行。
 */
export function findRunConfigIssue(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): RunConfigIssue | null {
  const reachable = reachableFromStart(nodes, edges);
  for (const node of nodes) {
    if (!reachable.has(node.id)) continue;
    if (node.data.kind === 'llm') {
      if (!node.data.modelId.trim()) {
        return { nodeId: node.id, message: EMPTY_MODEL_MESSAGE };
      }
      if (!node.data.userPrompt.trim()) {
        return { nodeId: node.id, message: EMPTY_USER_PROMPT_MESSAGE };
      }
    }
    if (node.data.kind === 'voiceRead') {
      if (!node.data.voiceId.trim()) {
        return { nodeId: node.id, message: EMPTY_VOICE_MESSAGE };
      }
      if (!node.data.userPrompt.trim()) {
        return { nodeId: node.id, message: EMPTY_SPEECH_TEXT_MESSAGE };
      }
    }
  }
  return null;
}

/** 可达的大模型是否要带城市。未连上的节点不触发定位。 */
export function reachableNeedsLocation(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): boolean {
  const reachable = reachableFromStart(nodes, edges);
  return nodes.some(
    (node) => reachable.has(node.id) && node.data.kind === 'llm' && node.data.useLocation,
  );
}
