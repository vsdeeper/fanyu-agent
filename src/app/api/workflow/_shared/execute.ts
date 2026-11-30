import type {
  SpeechAudioFormat,
  SpeechProviderId,
  SpeechSampleRate,
  SpeechStyleId,
} from '@/app/api/voices/_shared/types';
import type { ChatProviderId } from '@/lib/model/types';
import {
  ELSE_HANDLE,
  EMPTY_MODEL_MESSAGE,
  EMPTY_SPEECH_TEXT_MESSAGE,
  EMPTY_USER_PROMPT_MESSAGE,
  EMPTY_VOICE_MESSAGE,
  END_NOT_REACHED_MESSAGE,
  LLM_OUTPUT_FIELD,
  SERVICE_UNAVAILABLE_MESSAGE,
  VOICE_READ_AUDIO_FIELD,
  VOICE_READ_VOICE_FIELD,
  WORKFLOW_CHOICES_SOURCE_FIELD,
  WORKFLOW_SOURCES_FIELD,
  RUN_STUCK_MESSAGE,
} from './constants';
import {
  parseWorkflowChoices,
  readIncomingChoiceText,
  readIncomingText,
  stripWorkflowChoices,
  type WorkflowChoice,
} from './choices';
import { expandPromptPresets } from './prompt-presets';
import { interpolateTemplate } from './template';
import { getStartVariableLabel } from './variable-label';
import type {
  ConditionNodeData,
  ConditionOperator,
  ConfirmMode,
  NodeOutputMap,
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
  WorkflowSource,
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
}) => Promise<{ text: string; sources: WorkflowSource[]; choices?: WorkflowChoice[] }>;

/** 声音朗读只合成。复刻在配置时完成，这里不新建音色。 */
export type RunSpeech = (args: {
  nodeId: string;
  provider: SpeechProviderId;
  modelId: string;
  voiceId: string;
  text: string;
  rate: number;
  volume: number;
  /** 半音。发出请求前再换成接口的 pitch。 */
  pitch: number;
  style: SpeechStyleId;
  bassBoost: boolean;
  format: SpeechAudioFormat;
  sampleRate: SpeechSampleRate;
}) => Promise<{ url: string; voiceId: string }>;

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

export type ExecuteWorkflowResult =
  | { status: 'done'; outputs: Record<string, string>; nodeOutputs: NodeOutputMap }
  | {
      status: 'paused';
      nodeId: string;
      mode: ConfirmMode;
      preview: string;
      choices?: WorkflowChoice[];
      nodeOutputs: NodeOutputMap;
    };

/**
 * 沿已激活的边执行一张无环图。
 * 条件节点只激活命中的出边；没走到的节点标为跳过，汇合节点要等所有还会到达的上游完成。
 * 遇到还没有决定的确认节点时停住，不把它标成完成，也不继续下游。
 * priorOutputs 里已有结果的节点直接跳过，恢复运行时不再调用大模型。
 */
export async function executeWorkflow(options: {
  graph: WorkflowGraph;
  inputs: Record<string, string>;
  runLlm: RunLlm;
  /** 图里有声音朗读时必填。没有该节点的运行可以不传。 */
  runSpeech?: RunSpeech;
  priorOutputs?: NodeOutputMap;
  decisions?: Record<string, { text: string }>;
  signal?: AbortSignal;
  onNodeStart?: (nodeId: string) => void;
  onNodeEnd?: (nodeId: string, outputs: Record<string, string>) => void;
}): Promise<ExecuteWorkflowResult> {
  const {
    graph,
    inputs,
    runLlm,
    runSpeech,
    priorOutputs,
    decisions,
    signal,
    onNodeStart,
    onNodeEnd,
  } = options;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const start = graph.nodes.find((node) => node.data.kind === 'start');
  const end = graph.nodes.find((node) => node.data.kind === 'end');
  if (!start || start.data.kind !== 'start' || !end) {
    throw new WorkflowExecutionError(END_NOT_REACHED_MESSAGE);
  }

  for (const variable of start.data.variables) {
    if (variable.required && !(inputs[variable.key] ?? '').trim()) {
      throw new WorkflowExecutionError(`请填写${getStartVariableLabel(variable)}`);
    }
  }

  const status = new Map<string, NodeStatus>(graph.nodes.map((node) => [node.id, 'pending']));
  const nodeOutputs: NodeOutputMap = {};
  const chosenHandle = new Map<string, string>();
  for (const [nodeId, outputs] of Object.entries(priorOutputs ?? {})) {
    const node = byId.get(nodeId);
    if (!node) continue;
    nodeOutputs[nodeId] = { ...outputs };
    status.set(nodeId, 'done');
    if (node.data.kind === 'condition' && outputs.branch) {
      chosenHandle.set(nodeId, outputs.branch);
    }
  }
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

  const pauseAt = (node: WorkflowNode): ExecuteWorkflowResult => {
    if (node.data.kind !== 'confirm') {
      throw new WorkflowExecutionError(RUN_STUCK_MESSAGE);
    }
    const preview = readIncomingText(graph, node.id, nodeOutputs);
    return {
      status: 'paused',
      nodeId: node.id,
      mode: node.data.mode,
      preview,
      ...(node.data.mode === 'choice'
        ? { choices: parseWorkflowChoices(readIncomingChoiceText(graph, node.id, nodeOutputs)) }
        : {}),
      nodeOutputs,
    };
  };

  const runNode = async (node: WorkflowNode): Promise<ExecuteWorkflowResult | null> => {
    if (signal?.aborted) throw new WorkflowAbortedError();
    if (node.data.kind === 'confirm') {
      const decision = decisions?.[node.id];
      if (!decision) return pauseAt(node);
      onNodeStart?.(node.id);
      finish(node, { [LLM_OUTPUT_FIELD]: decision.text });
      return null;
    }
    onNodeStart?.(node.id);

    if (node.data.kind === 'start') {
      const outputs: Record<string, string> = {};
      for (const variable of node.data.variables) {
        outputs[variable.key] = inputs[variable.key] ?? '';
      }
      finish(node, outputs);
      return null;
    }

    if (node.data.kind === 'llm') {
      const modelId = node.data.modelId.trim();
      if (!modelId) throw new WorkflowExecutionError(EMPTY_MODEL_MESSAGE);
      const system = interpolateTemplate(
        expandPromptPresets(node.data.systemPrompt),
        nodeOutputs,
        graph.nodes,
      );
      const user = interpolateTemplate(
        expandPromptPresets(node.data.userPrompt),
        nodeOutputs,
        graph.nodes,
      ).trim();
      if (!user) throw new WorkflowExecutionError(EMPTY_USER_PROMPT_MESSAGE);
      const {
        text,
        sources,
        choices = [],
      } = await runLlm({
        nodeId: node.id,
        provider: node.data.provider,
        modelId,
        system,
        user,
        useLocation: node.data.useLocation,
        webSearch: node.data.webSearch,
      });
      const prose = stripWorkflowChoices(text);
      const fields: Record<string, string> = { [LLM_OUTPUT_FIELD]: prose };
      if (choices.length > 0) {
        fields[WORKFLOW_CHOICES_SOURCE_FIELD] = JSON.stringify({ options: choices });
      }
      if (sources.length > 0) fields[WORKFLOW_SOURCES_FIELD] = JSON.stringify(sources);
      finish(node, fields);
      return null;
    }

    if (node.data.kind === 'condition') {
      const handle = matchConditionHandle(node.data, nodeOutputs);
      chosenHandle.set(node.id, handle);
      finish(node, { branch: handle });
      return null;
    }

    if (node.data.kind === 'voiceRead') {
      const voiceId = node.data.voiceId.trim();
      if (!voiceId) throw new WorkflowExecutionError(EMPTY_VOICE_MESSAGE);
      const text = interpolateTemplate(
        expandPromptPresets(node.data.userPrompt),
        nodeOutputs,
        graph.nodes,
      ).trim();
      if (!text) throw new WorkflowExecutionError(EMPTY_SPEECH_TEXT_MESSAGE);
      if (!runSpeech) throw new WorkflowExecutionError(SERVICE_UNAVAILABLE_MESSAGE);
      const spoken = await runSpeech({
        nodeId: node.id,
        provider: node.data.provider,
        modelId: node.data.modelId,
        voiceId,
        text,
        rate: node.data.rate,
        volume: node.data.volume,
        pitch: node.data.pitch,
        style: node.data.style,
        bassBoost: node.data.bassBoost,
        format: node.data.format,
        sampleRate: node.data.sampleRate,
      });
      finish(node, {
        [VOICE_READ_AUDIO_FIELD]: spoken.url,
        [VOICE_READ_VOICE_FIELD]: spoken.voiceId,
      });
      return null;
    }

    const outputs: Record<string, string> = {};
    for (const item of node.data.outputs) {
      outputs[item.name] = readField(nodeOutputs, item.sourceNodeId, item.sourceField);
    }
    finish(node, outputs);
    return null;
  };

  const maxSteps = graph.nodes.length * graph.nodes.length + 4;
  for (let step = 0; step < maxSteps; step += 1) {
    if (signal?.aborted) throw new WorkflowAbortedError();
    if (status.get(end.id) === 'done') {
      return { status: 'done', outputs: nodeOutputs[end.id] ?? {}, nodeOutputs };
    }

    let progressed = false;
    for (const node of graph.nodes) {
      if (status.get(node.id) !== 'pending') continue;

      if (node.data.kind === 'start') {
        const paused = await runNode(node);
        if (paused) return paused;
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
        const paused = await runNode(node);
        if (paused) return paused;
        progressed = true;
        break;
      }

      status.set(node.id, 'skipped');
      progressed = true;
      break;
    }

    if (status.get(end.id) === 'done') {
      return { status: 'done', outputs: nodeOutputs[end.id] ?? {}, nodeOutputs };
    }
    if (!progressed) break;
  }

  const pending = graph.nodes.some((node) => status.get(node.id) === 'pending');
  throw new WorkflowExecutionError(pending ? RUN_STUCK_MESSAGE : END_NOT_REACHED_MESSAGE);
}
