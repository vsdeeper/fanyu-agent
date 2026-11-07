import { LLM_OUTPUT_FIELD, WORKFLOW_CHOICES_SOURCE_FIELD } from './constants';
import type { NodeOutputMap, WorkflowGraph } from './types';

/** 确认节点可点选的一项。detail 的内部写法由上游提示词决定。 */
export type WorkflowChoice = {
  id: string;
  title: string;
  detail: string;
};

function asChoice(value: unknown, seen: Set<string>): WorkflowChoice | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const detail = typeof row.detail === 'string' ? row.detail.trim() : '';
  if (!id || !title || !detail || seen.has(id)) return null;
  seen.add(id);
  return { id, title, detail };
}

/**
 * 把一段 JSON 收成选项列表。
 * 没有 options 数组时返回 null，调用方可以继续尝试别的片段。
 * options 存在但没有合法项时返回空数组。
 */
function parseOptionsJson(raw: string): WorkflowChoice[] | null {
  try {
    const json = JSON.parse(raw) as unknown;
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const options = (json as { options?: unknown }).options;
    if (!Array.isArray(options)) return null;
    const seen = new Set<string>();
    const choices: WorkflowChoice[] = [];
    for (const item of options) {
      const choice = asChoice(item, seen);
      if (choice) choices.push(choice);
    }
    return choices;
  } catch {
    return null;
  }
}

function lastParsed(chunks: string[]): WorkflowChoice[] | null {
  for (let index = chunks.length - 1; index >= 0; index -= 1) {
    const parsed = parseOptionsJson(chunks[index] ?? '');
    if (parsed) return parsed;
  }
  return null;
}

/**
 * 从大模型正文里取出 options。
 * 优先用末尾的 json 代码块；没有围栏时，从最后一个含 options 的对象尝试解析。
 * 解析不到时返回空数组。
 */
export function parseWorkflowChoices(text: string): WorkflowChoice[] {
  const fenced = [...text.matchAll(/```json\s*([\s\S]*?)```/gi)].map((match) => match[1] ?? '');
  const fromFence = lastParsed(fenced);
  if (fromFence) return fromFence;

  const bare = [...text.matchAll(/```\s*([\s\S]*?)```/g)]
    .map((match) => (match[1] ?? '').trim())
    .filter((chunk) => chunk.startsWith('{'));
  const fromBare = lastParsed(bare);
  if (fromBare) return fromBare;

  const open = /```json\b/i.exec(text);
  if (open?.index != null) {
    const raw = text
      .slice(open.index + open[0].length)
      .replace(/```\s*$/, '')
      .trim();
    const parsed = parseOptionsJson(raw);
    if (parsed) return parsed;
  }

  const marker = text.lastIndexOf('"options"');
  if (marker >= 0) {
    const brace = text.lastIndexOf('{', marker);
    if (brace >= 0) {
      const parsed = parseOptionsJson(text.slice(brace).trim());
      if (parsed) return parsed;
    }
  }
  return [];
}

/**
 * 提示词要求给出可选项，但正文里还没有能点的项。
 * 大模型常把调研写完就停，确认卡会空着；调用方可以再要一次 JSON。
 */
export function workflowChoicesMissing(system: string, text: string): boolean {
  if (!system.includes('options 给出')) return false;
  return parseWorkflowChoices(text).length === 0;
}

/** 去掉只给确认卡用的选项 JSON，留下给用户看、也传给下游模型的正文。 */
export function stripWorkflowChoices(text: string): string {
  const span = optionsSpan(text);
  if (!span) return text;
  return `${text.slice(0, span.start)}${text.slice(span.end)}`.replace(/\n{3,}/g, '\n\n').trimEnd();
}

function optionsSpan(text: string): { start: number; end: number } | null {
  const fenced = lastFence(text, /```json\s*([\s\S]*?)```/gi);
  if (fenced) return fenced;
  const bare = lastFence(text, /```\s*([\s\S]*?)```/g, (raw) => raw.trim().startsWith('{'));
  if (bare) return bare;

  const open = /```json\b/gi;
  let lastOpen: RegExpExecArray | null = null;
  for (const match of text.matchAll(open)) lastOpen = match;
  if (lastOpen?.index != null && !text.slice(lastOpen.index + lastOpen[0].length).includes('```')) {
    return { start: lastOpen.index, end: text.length };
  }

  const marker = text.lastIndexOf('"options"');
  if (marker >= 0) {
    const brace = text.lastIndexOf('{', marker);
    if (brace >= 0 && parseOptionsJson(text.slice(brace).trim())) {
      return { start: brace, end: text.length };
    }
  }
  return null;
}

function lastFence(
  text: string,
  pattern: RegExp,
  accept: (raw: string) => boolean = () => true,
): { start: number; end: number } | null {
  let found: { start: number; end: number } | null = null;
  for (const match of text.matchAll(pattern)) {
    const raw = match[1] ?? '';
    if (!accept(raw) || !parseOptionsJson(raw)) continue;
    const start = match.index ?? 0;
    found = { start, end: start + match[0].length };
  }
  return found;
}

/** 选中项写给下游的正文：标题、空行、说明。 */
export function composeChoiceText(choice: Pick<WorkflowChoice, 'title' | 'detail'>): string {
  return `${choice.title}\n\n${choice.detail}`;
}

/**
 * 取确认节点直接上游里已经写好的 text。
 * 按连线顺序找第一条非空正文。没有则返回空字符串。
 */
export function readIncomingText(
  graph: WorkflowGraph,
  nodeId: string,
  outputs: NodeOutputMap,
): string {
  return readIncomingField(graph, nodeId, outputs, LLM_OUTPUT_FIELD);
}

/** 确认卡解析选项用的原文。新结果放在独立字段里，旧结果仍从正文里取。 */
export function readIncomingChoiceText(
  graph: WorkflowGraph,
  nodeId: string,
  outputs: NodeOutputMap,
): string {
  const raw = readIncomingField(graph, nodeId, outputs, WORKFLOW_CHOICES_SOURCE_FIELD);
  if (raw) return raw;
  return readIncomingText(graph, nodeId, outputs);
}

function readIncomingField(
  graph: WorkflowGraph,
  nodeId: string,
  outputs: NodeOutputMap,
  field: string,
): string {
  for (const edge of graph.edges) {
    if (edge.target !== nodeId) continue;
    const text = outputs[edge.source]?.[field];
    if (typeof text === 'string' && text.trim()) return text;
  }
  return '';
}
