import type { ChatProviderId } from '@/app/api/chat/_shared/chat-settings';
import {
  ELSE_HANDLE,
  EMPTY_MODEL_MESSAGE,
  EMPTY_USER_PROMPT_MESSAGE,
  END_NOT_REACHED_MESSAGE,
  LLM_OUTPUT_FIELD,
  RUN_STUCK_MESSAGE,
} from './constants';
import { interpolateTemplate } from './template';
import type {
  ConditionNodeData,
  ConditionOperator,
  NodeOutputMap,
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
} from './types';

export class WorkflowExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkflowExecutionError';
  }
}

export class WorkflowAbortedError extends Error {
  constructor() {
    super('已停止');
    this.name = 'WorkflowAbortedError';
  }
}

export type RunLlm = (args: {
  nodeId: string;
  provider: ChatProviderId;
  modelId: string;
  system: string;
  user: string;
  useLocation: boolean;
  webSearch: boolean;
}) => Promise<string>;

type NodeStatus = 'pending' | 'done' | 'skipped';

function readField(outputs: NodeOutputMap, nodeId: string, field: string): string {
  if (!nodeId || !field) return '';
  return outputs[nodeId]?.[field] ?? '';
}

function matches(operator: ConditionOperator, actual: string, expected: string): boolean {
  const left = actual.trim();
  const right = expected.trim();
  if (operator === 'empty') return left === '';
  if (operator === 'notEmpty') return left !== '';
  if (operator === 'eq') return left === right;
  if (operator === 'contains') return right !== '' && left.includes(right);
  return false;
}

/** 按书写顺序命中第一条分支，否则走 else。 */
export function matchConditionHandle(data: ConditionNodeData, outputs: NodeOutputMap): string {
  for (const item of data.cases) {
    const actual = readField(outputs, item.sourceNodeId, item.sourceField);
    if (matches(item.operator, actual, item.value)) return item.id;
  }
  return ELSE_HANDLE;
}

/**
 * 沿已激活的边执行一张无环图。
 * 条件节点只激活命中的出边；没走到的节点标为跳过，汇合节点要等所有还会到达的上游完成。
 */
export async function executeWorkflow(options: {
  graph: WorkflowGraph;
  inputs: Record<string, string>;
  runLlm: RunLlm;
  signal?: AbortSignal;
  onNodeStart?: (nodeId: string) => void;
  onNodeEnd?: (nodeId: string, outputs: Record<string, string>) => void;
}): Promise<{ outputs: Record<string, string> }> {
  const { graph, inputs, runLlm, signal, onNodeStart, onNodeEnd } = options;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const start = graph.nodes.find((node) => node.data.kind === 'start');
  const end = graph.nodes.find((node) => node.data.kind === 'end');
  if (!start || start.data.kind !== 'start' || !end) {
    throw new WorkflowExecutionError(END_NOT_REACHED_MESSAGE);
  }

  for (const variable of start.data.variables) {
    if (variable.required && !(inputs[variable.name] ?? '').trim()) {
      throw new WorkflowExecutionError(`请填写${variable.name}`);
    }
  }

  const status = new Map<string, NodeStatus>(graph.nodes.map((node) => [node.id, 'pending']));
  const nodeOutputs: NodeOutputMap = {};
  const chosenHandle = new Map<string, string>();
  const incomingOf = new Map<string, WorkflowEdge[]>();
  for (const edge of graph.edges) {
    const list = incomingOf.get(edge.target) ?? [];
    list.push(edge);
    incomingOf.set(edge.target, list);
  }

  const edgeResolved = (edge: WorkflowEdge) => {
    const source = status.get(edge.source);
    return source === 'done' || source === 'skipped';
  };

  const edgeActive = (edge: WorkflowEdge) => {
    if (status.get(edge.source) !== 'done') return false;
    const source = byId.get(edge.source);
    if (source?.data.kind === 'condition') {
      return chosenHandle.get(edge.source) === edge.sourceHandle;
    }
    return true;
  };

  const finish = (node: WorkflowNode, outputs: Record<string, string>) => {
    nodeOutputs[node.id] = outputs;
    status.set(node.id, 'done');
    onNodeEnd?.(node.id, outputs);
  };

  const runNode = async (node: WorkflowNode) => {
    if (signal?.aborted) throw new WorkflowAbortedError();
    onNodeStart?.(node.id);

    if (node.data.kind === 'start') {
      const outputs: Record<string, string> = {};
      for (const variable of node.data.variables) {
        outputs[variable.name] = inputs[variable.name] ?? '';
      }
      finish(node, outputs);
      return;
    }

    if (node.data.kind === 'llm') {
      const modelId = node.data.modelId.trim();
      if (!modelId) throw new WorkflowExecutionError(EMPTY_MODEL_MESSAGE);
      const system = interpolateTemplate(node.data.systemPrompt, nodeOutputs);
      const user = interpolateTemplate(node.data.userPrompt, nodeOutputs).trim();
      if (!user) throw new WorkflowExecutionError(EMPTY_USER_PROMPT_MESSAGE);
      const text = await runLlm({
        nodeId: node.id,
        provider: node.data.provider,
        modelId,
        system,
        user,
        useLocation: node.data.useLocation,
        webSearch: node.data.webSearch,
      });
      finish(node, { [LLM_OUTPUT_FIELD]: text });
      return;
    }

    if (node.data.kind === 'condition') {
      const handle = matchConditionHandle(node.data, nodeOutputs);
      chosenHandle.set(node.id, handle);
      finish(node, { branch: handle });
      return;
    }

    const outputs: Record<string, string> = {};
    for (const item of node.data.outputs) {
      outputs[item.name] = readField(nodeOutputs, item.sourceNodeId, item.sourceField);
    }
    finish(node, outputs);
  };

  const maxSteps = graph.nodes.length * graph.nodes.length + 4;
  for (let step = 0; step < maxSteps; step += 1) {
    if (signal?.aborted) throw new WorkflowAbortedError();
    if (status.get(end.id) === 'done') {
      return { outputs: nodeOutputs[end.id] ?? {} };
    }

    let progressed = false;
    for (const node of graph.nodes) {
      if (status.get(node.id) !== 'pending') continue;

      if (node.data.kind === 'start') {
        await runNode(node);
        progressed = true;
        break;
      }

      const incoming = incomingOf.get(node.id) ?? [];
      if (incoming.length === 0) {
        status.set(node.id, 'skipped');
        progressed = true;
        break;
      }
      if (!incoming.every(edgeResolved)) continue;

      if (incoming.some(edgeActive)) {
        await runNode(node);
        progressed = true;
        break;
      }

      status.set(node.id, 'skipped');
      progressed = true;
      break;
    }

    if (status.get(end.id) === 'done') {
      return { outputs: nodeOutputs[end.id] ?? {} };
    }
    if (!progressed) break;
  }

  const pending = graph.nodes.some((node) => status.get(node.id) === 'pending');
  throw new WorkflowExecutionError(pending ? RUN_STUCK_MESSAGE : END_NOT_REACHED_MESSAGE);
}
