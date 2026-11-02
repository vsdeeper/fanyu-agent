import { LLM_OUTPUT_FIELD } from './constants';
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
  for (const edge of graph.edges) {
    if (edge.target !== nodeId) continue;
    const text = outputs[edge.source]?.[LLM_OUTPUT_FIELD];
    if (typeof text === 'string' && text.trim()) return text;
  }
  return '';
}
