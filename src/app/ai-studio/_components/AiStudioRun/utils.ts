import { isWorkflowAudioUrl } from '@/app/api/workflow/_shared/audio-url';
import {
  ELSE_HANDLE,
  LLM_OUTPUT_FIELD,
  VOICE_READ_AUDIO_FIELD,
  VOICE_READ_AUDIO_LABEL,
} from '@/app/api/workflow/_shared/constants';
import { getStartVariableLabel } from '@/app/api/workflow/_shared/variable-label';
import {
  parseWorkflowChoices,
  readIncomingChoiceText,
  stripWorkflowChoices,
  type WorkflowChoice,
} from '@/app/api/workflow/_shared/choices';
import type { ConfirmMode, WorkflowNode } from '@/app/api/workflow/_shared/types';
import { displayedWordCount, wordCountText } from '@/app/api/workflow/_shared/word-count';
import type { AiStudioTaskDetail } from '@/app/api/ai-studio/_shared/types';

export type RunStepModel = {
  nodeId: string;
  title: string;
  status: 'wait' | 'process' | 'finish';
  text: string;
  /** 大模型、结束节点的正文用 Markdown 渲染。 */
  markdown: boolean;
  /** 声音朗读或结束节点里的本地音频。 */
  audios: { name: string; url: string }[];
  /** 正文还在增长，交给 XMarkdown 按流式排版。 */
  streaming: boolean;
  /** 开启字数且有可展示正文时的字数。 */
  wordCount: number | null;
  confirm: {
    mode: ConfirmMode;
    choices: WorkflowChoice[];
    savedText: string;
    /** 已经从该确认节点往下跑过，卡片先锁住。 */
    settled: boolean;
  } | null;
};

function nodeMap(detail: AiStudioTaskDetail): Map<string, WorkflowNode> {
  return new Map(detail.graph.nodes.map((node) => [node.id, node]));
}

/**
 * 从开始节点顺着连线列出全部节点。
 * 没连上的节点补在后面，这样还没运行时也能看到整张工作流。
 */
function orderedNodeIds(detail: AiStudioTaskDetail): string[] {
  const present = new Set(detail.graph.nodes.map((node) => node.id));
  const outgoing = new Map<string, string[]>();
  for (const edge of detail.graph.edges) {
    if (!present.has(edge.source) || !present.has(edge.target)) continue;
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge.target);
    outgoing.set(edge.source, list);
  }
  const start = detail.graph.nodes.find((node) => node.data.kind === 'start');
  const ordered: string[] = [];
  const seen = new Set<string>();
  const queue = start ? [start.id] : [];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id) || !present.has(id)) continue;
    seen.add(id);
    ordered.push(id);
    for (const target of outgoing.get(id) ?? []) queue.push(target);
  }
  for (const node of detail.graph.nodes) {
    if (!seen.has(node.id)) ordered.push(node.id);
  }
  return ordered;
}

function stepStatus(detail: AiStudioTaskDetail, nodeId: string): RunStepModel['status'] {
  if (detail.activeNodeId === nodeId || detail.paused?.nodeId === nodeId) return 'process';
  if (detail.nodeOutputs[nodeId]) return 'finish';
  return 'wait';
}

function conditionText(node: WorkflowNode, handle: string): string {
  if (node.data.kind !== 'condition') return '';
  if (handle === ELSE_HANDLE) return '其他';
  const index = node.data.cases.findIndex((item) => item.id === handle);
  return index >= 0 ? `条件 ${index + 1}` : '分支';
}

function stepText(detail: AiStudioTaskDetail, node: WorkflowNode, active: boolean): string {
  const outputs = detail.nodeOutputs[node.id];
  if (node.data.kind === 'start') {
    const fields = outputs ?? {};
    return node.data.variables
      .map((variable) => `${getStartVariableLabel(variable)}：${fields[variable.key] ?? ''}`)
      .join('\n');
  }
  if (node.data.kind === 'llm') {
    // 落库正文已去掉选项 JSON；进行中的 activeText 还带着，渲染前同样去掉。
    const raw =
      active && detail.activeText ? detail.activeText : (outputs?.[LLM_OUTPUT_FIELD] ?? '');
    return stripWorkflowChoices(raw);
  }
  if (node.data.kind === 'condition') return conditionText(node, outputs?.branch ?? '');
  if (node.data.kind === 'voiceRead') return '';
  if (node.data.kind === 'end') {
    return node.data.outputs
      .filter((item) => !isWorkflowAudioUrl(outputs?.[item.name] ?? ''))
      .map((item) => `${item.name}\n${outputs?.[item.name] ?? ''}`)
      .join('\n\n');
  }
  return '';
}

/** 这一步可以播放的本地音频。供应商临时地址不会出现在这里。 */
function stepAudios(
  detail: AiStudioTaskDetail,
  node: WorkflowNode,
): { name: string; url: string }[] {
  const outputs = detail.nodeOutputs[node.id];
  if (!outputs) return [];
  if (node.data.kind === 'voiceRead') {
    const url = outputs[VOICE_READ_AUDIO_FIELD] ?? '';
    return isWorkflowAudioUrl(url) ? [{ name: VOICE_READ_AUDIO_LABEL, url }] : [];
  }
  if (node.data.kind === 'end') {
    return node.data.outputs.flatMap((item) => {
      const url = outputs[item.name] ?? '';
      return isWorkflowAudioUrl(url) ? [{ name: item.name, url }] : [];
    });
  }
  return [];
}

/** 大模型节点是否开启字数。旧图缺字段时按默认开启。 */
function llmWordCountFlags(detail: AiStudioTaskDetail): Record<string, boolean> {
  const flags: Record<string, boolean> = {};
  for (const node of detail.graph.nodes) {
    if (node.data.kind === 'llm') flags[node.id] = node.data.wordCount !== false;
  }
  return flags;
}

/**
 * 当前步骤要显示的字数。
 * 大模型统计正在展示的正文；结束节点只统计已开启来源的字段正文。
 */
function stepWordCount(
  detail: AiStudioTaskDetail,
  node: WorkflowNode,
  text: string,
): number | null {
  if (node.data.kind === 'llm') {
    return displayedWordCount(
      wordCountText({
        kind: 'llm',
        nodeId: node.id,
        text,
        flags: { [node.id]: node.data.wordCount !== false },
      }),
    );
  }
  if (node.data.kind !== 'end') return null;
  return displayedWordCount(
    wordCountText({
      kind: 'end',
      nodeId: node.id,
      text: '',
      outputs: detail.nodeOutputs[node.id],
      flags: llmWordCountFlags(detail),
      sources: node.data.outputs.map((item) => ({
        name: item.name,
        sourceNodeId: item.sourceNodeId,
      })),
    }),
  );
}

/**
 * 确认节点是否已经往下跑过。
 * 当前正停在这个节点时仍可直接操作，不算已经跑过。
 */
function confirmSettled(detail: AiStudioTaskDetail, nodeId: string): boolean {
  return Boolean(detail.nodeOutputs[nodeId]) && detail.paused?.nodeId !== nodeId;
}

function confirmOf(detail: AiStudioTaskDetail, node: WorkflowNode): RunStepModel['confirm'] {
  if (node.data.kind !== 'confirm') return null;
  const saved = detail.nodeOutputs[node.id]?.[LLM_OUTPUT_FIELD] ?? '';
  const settled = confirmSettled(detail, node.id);
  if (detail.paused?.nodeId === node.id) {
    return {
      mode: detail.paused.mode,
      choices: detail.paused.choices,
      savedText: saved || (detail.paused.mode === 'text' ? detail.paused.preview : ''),
      settled,
    };
  }
  const incoming = readIncomingChoiceText(detail.graph, node.id, detail.nodeOutputs);
  return {
    mode: node.data.mode,
    choices: node.data.mode === 'choice' ? parseWorkflowChoices(incoming) : [],
    savedText: saved,
    settled,
  };
}

/**
 * 把绑定工作流的全部节点画成步骤。
 * 还没走到的节点只显示标题；已完成的产出一次列出，不从第一步重播。
 */
export function buildRunSteps(detail: AiStudioTaskDetail): RunStepModel[] {
  const nodes = nodeMap(detail);
  return orderedNodeIds(detail).flatMap((nodeId) => {
    const node = nodes.get(nodeId);
    if (!node) return [];
    const status = stepStatus(detail, nodeId);
    const reached = status !== 'wait';
    const active = detail.status === 'running' && detail.activeNodeId === nodeId;
    const text = reached ? stepText(detail, node, active) : '';
    return [
      {
        nodeId,
        title: node.data.title,
        status,
        text,
        markdown: node.data.kind === 'llm' || node.data.kind === 'end',
        audios: reached ? stepAudios(detail, node) : [],
        streaming: active && node.data.kind === 'llm' && Boolean(detail.activeText),
        wordCount: reached ? stepWordCount(detail, node, text) : null,
        confirm: reached ? confirmOf(detail, node) : null,
      },
    ];
  });
}

/** 开始节点的变量。没有开始节点时返回空。 */
export function startVariablesOf(detail: AiStudioTaskDetail) {
  const start = detail.graph.nodes.find((node) => node.data.kind === 'start');
  if (!start || start.data.kind !== 'start') return [];
  return start.data.variables;
}
