import { LLM_OUTPUT_FIELD, WORKFLOW_CHOICES_SOURCE_FIELD } from './constants';
import type { NodeOutputMap, WorkflowGraph } from './types';

/**
 * 确认节点可点选的一项。
 * detail 的内部写法由上游提示词决定；summary 只用于卡片展示，历史数据缺该字段时为空串。
 */
export type WorkflowChoice = {
  id: string;
  title: string;
  summary: string;
  detail: string;
};

function asChoice(value: unknown, seen: Set<string>): WorkflowChoice | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  const detail = typeof row.detail === 'string' ? row.detail.trim() : '';
  const summary = typeof row.summary === 'string' ? row.summary.trim() : '';
  if (!id || !title || !detail || seen.has(id)) return null;
  seen.add(id);
  return { id, title, summary, detail };
}

/**
 * 把一段 JSON 收成选项列表。
 * 没有 options 数组时返回 null，调用方可以继续尝试别的片段。
 * 原文能解析、但没有合法项时返回空数组，调用方应停在这一块。
 * 只有修掉未转义引号后才解析成功、且一项合法选项都没有时返回 null，
 * 避免后面的坏块盖住前面已经能用的选项。
 */
function parseOptionsJson(raw: string): WorkflowChoice[] | null {
  const direct = parseJsonObject(raw);
  if (direct) return readChoices(direct);
  const repaired = parseJsonObject(repairEmbeddedQuotes(raw));
  if (!repaired) return null;
  const choices = readChoices(repaired);
  if (!choices || choices.length === 0) return null;
  return choices;
}

/** options 不是数组时返回 null；是数组时收下合法项，一项都没有则得到空数组。 */
function readChoices(json: { options?: unknown }): WorkflowChoice[] | null {
  const options = json.options;
  if (!Array.isArray(options)) return null;
  const seen = new Set<string>();
  const choices: WorkflowChoice[] = [];
  for (const item of options) {
    const choice = asChoice(item, seen);
    if (choice) choices.push(choice);
  }
  return choices;
}

/** 解析一段 JSON 对象；不是对象、是数组或解析失败时返回 null。 */
function parseJsonObject(raw: string): { options?: unknown } | null {
  try {
    const json = JSON.parse(raw) as unknown;
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    return json as { options?: unknown };
  } catch {
    return null;
  }
}

/**
 * 模型偶尔在字符串值里写未转义的半角引号，JSON.parse 会直接失败。
 * 仅在原始解析失败后兜底。引号后若是正文（例如「可以」,再看）就转义；
 * 值里的冒号同样转义，否则「备注":」会被截成下一个字段。
 * 只有后面确实是 JSON 结构（对象或数组结束、下一个键）才当成闭合。
 */
function repairEmbeddedQuotes(input: string): string {
  let output = '';
  let inString = false;
  let stringIsKey = false;
  const containers: Array<'object' | 'array'> = [];
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (char === '\\') {
      output += char + (input[index + 1] ?? '');
      index += 1;
      continue;
    }
    if (char !== '"') {
      if (!inString) {
        if (char === '{') containers.push('object');
        else if (char === '[') containers.push('array');
        else if (char === '}' || char === ']') containers.pop();
      }
      output += char;
      continue;
    }
    if (!inString) {
      inString = true;
      stringIsKey = isObjectKey(input, index, containers);
      output += char;
      continue;
    }
    if (isStructuralCloser(input, index, stringIsKey)) {
      inString = false;
      output += char;
    } else {
      output += '\\"';
    }
  }
  return output;
}

/** 开引号前是 `{` 或对象里的 `,` 时，这段字符串是键，后面的冒号才是闭合。 */
function isObjectKey(
  input: string,
  openQuote: number,
  containers: Array<'object' | 'array'>,
): boolean {
  if (containers.at(-1) !== 'object') return false;
  const previous = input[skipWhitespaceBackward(input, openQuote - 1)];
  return previous === '{' || previous === ',';
}

/**
 * 判断这个引号是不是字符串的真正结尾。
 * 逗号后面必须是 `}`、`]` 或 `"键":`，正文里的逗号不能当字段分隔。
 */
function isStructuralCloser(input: string, quoteIndex: number, stringIsKey: boolean): boolean {
  const probe = skipWhitespace(input, quoteIndex + 1);
  const following = input[probe];
  if (following === '}' || following === ']') return true;
  if (following === ':') return stringIsKey;
  if (following !== ',') return false;
  const afterComma = skipWhitespace(input, probe + 1);
  const next = input[afterComma];
  if (next === '}' || next === ']') return true;
  if (next !== '"') return false;
  return looksLikeKey(input, afterComma);
}

/** 从这处开引号起，跳过字符串后紧跟冒号，才是下一个键。 */
function looksLikeKey(input: string, openQuote: number): boolean {
  let index = openQuote + 1;
  while (index < input.length) {
    const char = input[index];
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '"') return input[skipWhitespace(input, index + 1)] === ':';
    index += 1;
  }
  return false;
}

function skipWhitespace(input: string, index: number): number {
  let probe = index;
  while (probe < input.length && /\s/.test(input[probe] ?? '')) probe += 1;
  return probe;
}

function skipWhitespaceBackward(input: string, index: number): number {
  let probe = index;
  while (probe >= 0 && /\s/.test(input[probe] ?? '')) probe -= 1;
  return probe;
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

/** 选中项写给下游的正文：标题、空行、完整说明。 */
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
