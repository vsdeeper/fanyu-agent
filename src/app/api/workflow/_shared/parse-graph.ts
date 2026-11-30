import { z } from 'zod';
import {
  DEFAULT_SPEECH_AUDIO_FORMAT,
  DEFAULT_SPEECH_BASS_BOOST,
  DEFAULT_SPEECH_PITCH,
  DEFAULT_SPEECH_SAMPLE_RATE,
  DEFAULT_SPEECH_STYLE,
  SPEECH_AUDIO_FORMATS,
  SPEECH_MODELS,
  SPEECH_PITCH_MAX,
  SPEECH_PITCH_MIN,
  SPEECH_RATE_MAX,
  SPEECH_RATE_MIN,
  SPEECH_STYLE_IDS,
  SPEECH_VOLUME_MAX,
  SPEECH_VOLUME_MIN,
} from '@/app/api/voices/_shared/constants';
import { isSpeechSampleRate } from '@/app/api/voices/_shared/speech-settings';
import { SPEECH_PROVIDER_IDS } from '@/app/api/voices/_shared/types';
import {
  ELSE_HANDLE,
  DUPLICATE_VARIABLE_KEY_MESSAGE,
  GRAPH_CYCLE_MESSAGE,
  GRAPH_END_MESSAGE,
  GRAPH_INVALID_MESSAGE,
  GRAPH_NAME_MESSAGE,
  GRAPH_NAME_TOO_LONG_MESSAGE,
  GRAPH_START_MESSAGE,
  VARIABLE_KEY_INVALID_MESSAGE,
  VARIABLE_NAME_PATTERN,
  VARIABLE_NAME_REQUIRED_MESSAGE,
  WORKFLOW_NAME_MAX,
} from './constants';
import { findEndOutputNameIssue, findEndOutputNameIssueInGraph } from './output-name';
import type { StartVariable, WorkflowEdge, WorkflowGraph, WorkflowNode } from './types';

const variableInputSchema = z.object({
  key: z.string().regex(VARIABLE_NAME_PATTERN).optional(),
  name: z.string().max(100).optional(),
  required: z.boolean(),
});

/** 归一化开始变量：新格式用 key，变量名去掉首尾空白后必填；旧图技术标识存在 name 里，迁移成 key 并把 name 回退为该值。 */
const variableSchema = variableInputSchema.transform((raw, ctx): StartVariable => {
  if (raw.key) {
    const displayName = raw.name?.trim() ?? '';
    if (!displayName) {
      ctx.addIssue({ code: 'custom', message: VARIABLE_NAME_REQUIRED_MESSAGE });
      return z.NEVER;
    }
    return { key: raw.key, name: displayName, required: raw.required };
  }
  const legacyKey = raw.name?.trim() ?? '';
  if (!VARIABLE_NAME_PATTERN.test(legacyKey)) {
    ctx.addIssue({ code: 'custom', message: GRAPH_INVALID_MESSAGE });
    return z.NEVER;
  }
  return { key: legacyKey, name: legacyKey, required: raw.required };
});

const startSchema = z.object({
  kind: z.literal('start'),
  title: z.string().trim().min(1).max(40),
  variables: z.array(variableSchema).min(1).max(20),
});

const llmSchema = z.object({
  kind: z.literal('llm'),
  title: z.string().trim().min(1).max(40),
  provider: z.enum(['deepseek', 'ark', 'zhipu']),
  modelId: z.string().max(200),
  systemPrompt: z.string().max(20_000),
  userPrompt: z.string().max(20_000),
  useLocation: z.boolean().default(true),
  webSearch: z.boolean().default(true),
  wordCount: z.boolean().default(true),
});

const conditionCaseSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  sourceNodeId: z.string().max(64),
  sourceField: z.string().max(64),
  operator: z.enum(['eq', 'contains', 'empty', 'notEmpty']),
  value: z.string().max(2_000),
});

const conditionSchema = z.object({
  kind: z.literal('condition'),
  title: z.string().trim().min(1).max(40),
  cases: z.array(conditionCaseSchema).max(12),
});

const confirmSchema = z.object({
  kind: z.literal('confirm'),
  title: z.string().trim().min(1).max(40),
  mode: z.enum(['choice', 'text']),
});

const endOutputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  sourceNodeId: z.string().max(64),
  sourceField: z.string().max(64),
});

const endSchema = z.object({
  kind: z.literal('end'),
  title: z.string().trim().min(1).max(40),
  outputs: z.array(endOutputSchema).max(20),
});

const voiceReadSchema = z
  .object({
    kind: z.literal('voiceRead'),
    title: z.string().trim().min(1).max(40),
    provider: z.enum(SPEECH_PROVIDER_IDS),
    modelId: z.string().trim().min(1).max(200),
    voiceId: z.string().trim().max(200),
    userPrompt: z.string().max(20_000),
    rate: z.number().min(SPEECH_RATE_MIN).max(SPEECH_RATE_MAX),
    volume: z.number().int().min(SPEECH_VOLUME_MIN).max(SPEECH_VOLUME_MAX),
    pitch: z
      .number()
      .int()
      .min(SPEECH_PITCH_MIN)
      .max(SPEECH_PITCH_MAX)
      .default(DEFAULT_SPEECH_PITCH),
    style: z.enum(SPEECH_STYLE_IDS).default(DEFAULT_SPEECH_STYLE),
    bassBoost: z.boolean().default(DEFAULT_SPEECH_BASS_BOOST),
    format: z.enum(SPEECH_AUDIO_FORMATS).default(DEFAULT_SPEECH_AUDIO_FORMAT),
    sampleRate: z.number().refine(isSpeechSampleRate).default(DEFAULT_SPEECH_SAMPLE_RATE),
  })
  .superRefine((data, ctx) => {
    const known = SPEECH_MODELS[data.provider].some((model) => model.id === data.modelId);
    if (known) return;
    ctx.addIssue({ code: 'custom', path: ['modelId'], message: '模型不在该供应商的清单里' });
  });

const nodeSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  type: z.literal('workflow'),
  position: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
  }),
  data: z.discriminatedUnion('kind', [
    startSchema,
    llmSchema,
    conditionSchema,
    confirmSchema,
    voiceReadSchema,
    endSchema,
  ]),
  selected: z.boolean().optional(),
});

const edgeSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: z.string().max(64).optional(),
});

const viewportSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  zoom: z.number().finite().positive(),
});

const graphSchema = z.object({
  nodes: z.array(nodeSchema).min(2).max(40),
  edges: z.array(edgeSchema).max(80),
  viewport: viewportSchema.optional(),
  direction: z.enum(['horizontal', 'vertical']).optional(),
  interactive: z.boolean().optional(),
  panel: z.enum(['config', 'run']).optional(),
});

export type ParseGraphResult = { ok: true; graph: WorkflowGraph } | { ok: false; message: string };

/** 有向图是否存在环。保存和运行前都拒绝带环的图。 */
export function hasDirectedCycle(
  nodes: readonly { id: string }[],
  edges: readonly WorkflowEdge[],
): boolean {
  const adjacent = new Map<string, string[]>();
  for (const node of nodes) adjacent.set(node.id, []);
  for (const edge of edges) adjacent.get(edge.source)?.push(edge.target);

  const color = new Map<string, 0 | 1 | 2>();
  const visit = (id: string): boolean => {
    color.set(id, 1);
    for (const next of adjacent.get(id) ?? []) {
      const state = color.get(next) ?? 0;
      if (state === 1) return true;
      if (state === 0 && visit(next)) return true;
    }
    color.set(id, 2);
    return false;
  };

  for (const node of nodes) {
    if ((color.get(node.id) ?? 0) === 0 && visit(node.id)) return true;
  }
  return false;
}

function unique(values: string[]): boolean {
  return new Set(values).size === values.length;
}

/**
 * 在通用结构校验之前先看原始图里的开始变量。
 * 变量名留空、Key 不合法或重复时，schema 失败会被收成「流程图无效」。
 * 没有 key 的旧变量只参加查重；格式不对仍交给后面的结构校验。
 */
function findStartVariableIssueInGraph(input: unknown): string | null {
  if (!input || typeof input !== 'object' || !('nodes' in input)) return null;
  const nodes = (input as { nodes?: unknown }).nodes;
  if (!Array.isArray(nodes)) return null;

  for (const node of nodes) {
    if (!node || typeof node !== 'object' || !('data' in node)) continue;
    const data = (node as { data?: unknown }).data;
    if (!data || typeof data !== 'object') continue;
    if ((data as { kind?: unknown }).kind !== 'start') continue;
    const variables = (data as { variables?: unknown }).variables;
    if (!Array.isArray(variables)) continue;
    const issue = findStartVariableIssue(variables);
    if (issue) return issue;
  }
  return null;
}

/** 新格式先查 Key，再查变量名；旧格式的 name 只当作即将迁过去的 key。 */
function findStartVariableIssue(variables: readonly unknown[]): string | null {
  const seen = new Set<string>();
  const displayNames: unknown[] = [];

  for (const item of variables) {
    if (!item || typeof item !== 'object') continue;
    const record = item as { key?: unknown; name?: unknown };
    if (!('key' in record) || record.key === undefined) {
      const legacyKey = typeof record.name === 'string' ? record.name.trim() : '';
      if (!VARIABLE_NAME_PATTERN.test(legacyKey)) continue;
      if (seen.has(legacyKey)) return DUPLICATE_VARIABLE_KEY_MESSAGE;
      seen.add(legacyKey);
      continue;
    }

    const key = typeof record.key === 'string' ? record.key : '';
    if (!VARIABLE_NAME_PATTERN.test(key)) return VARIABLE_KEY_INVALID_MESSAGE;
    if (seen.has(key)) return DUPLICATE_VARIABLE_KEY_MESSAGE;
    seen.add(key);
    displayNames.push(record.name);
  }

  for (const name of displayNames) {
    const displayName = typeof name === 'string' ? name.trim() : '';
    if (!displayName) return VARIABLE_NAME_REQUIRED_MESSAGE;
  }
  return null;
}

/**
 * 校验并收成可落盘的图。
 * 条件节点上已删除分支留下的连线会被丢掉，避免挡住保存。
 */
export function parseWorkflowGraph(input: unknown): ParseGraphResult {
  const nameIssue = findEndOutputNameIssueInGraph(input);
  if (nameIssue) return { ok: false, message: nameIssue };

  const variableIssue = findStartVariableIssueInGraph(input);
  if (variableIssue) return { ok: false, message: variableIssue };

  const parsed = graphSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: GRAPH_INVALID_MESSAGE };

  const nodes: WorkflowNode[] = parsed.data.nodes.map((node) => {
    const next = { ...node } as WorkflowNode;
    if (next.selected !== true) delete next.selected;
    return next;
  });
  if (!unique(nodes.map((node) => node.id))) {
    return { ok: false, message: GRAPH_INVALID_MESSAGE };
  }

  const starts = nodes.filter((node) => node.data.kind === 'start');
  const ends = nodes.filter((node) => node.data.kind === 'end');
  if (starts.length !== 1) return { ok: false, message: GRAPH_START_MESSAGE };
  if (ends.length !== 1) return { ok: false, message: GRAPH_END_MESSAGE };

  const start = starts[0];
  if (
    start &&
    start.data.kind === 'start' &&
    !unique(start.data.variables.map((item) => item.key))
  ) {
    return { ok: false, message: DUPLICATE_VARIABLE_KEY_MESSAGE };
  }

  for (const node of nodes) {
    if (node.data.kind === 'condition' && !unique(node.data.cases.map((item) => item.id))) {
      return { ok: false, message: GRAPH_INVALID_MESSAGE };
    }
    if (node.data.kind === 'end') {
      const issue = findEndOutputNameIssue(node.data.outputs);
      if (issue) return { ok: false, message: issue };
    }
    if (node.data.kind === 'condition' && node.data.cases.some((item) => item.id === ELSE_HANDLE)) {
      return { ok: false, message: GRAPH_INVALID_MESSAGE };
    }
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges: WorkflowEdge[] = [];
  const edgeIds = new Set<string>();

  for (const edge of parsed.data.edges) {
    if (edgeIds.has(edge.id)) return { ok: false, message: GRAPH_INVALID_MESSAGE };
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target || source.id === target.id) {
      return { ok: false, message: GRAPH_INVALID_MESSAGE };
    }
    if (source.data.kind === 'end' || target.data.kind === 'start') {
      return { ok: false, message: GRAPH_INVALID_MESSAGE };
    }
    if (source.data.kind === 'condition') {
      const handle = edge.sourceHandle;
      if (!handle) continue;
      const known = handle === ELSE_HANDLE || source.data.cases.some((item) => item.id === handle);
      if (!known) continue;
      edges.push({ id: edge.id, source: edge.source, target: edge.target, sourceHandle: handle });
    } else {
      edges.push({ id: edge.id, source: edge.source, target: edge.target });
    }
    edgeIds.add(edge.id);
  }

  if (hasDirectedCycle(nodes, edges)) return { ok: false, message: GRAPH_CYCLE_MESSAGE };

  const graph: WorkflowGraph = { nodes, edges };
  if (parsed.data.viewport) graph.viewport = parsed.data.viewport;
  if (parsed.data.direction) graph.direction = parsed.data.direction;
  if (parsed.data.interactive === false) graph.interactive = false;
  if (parsed.data.panel) graph.panel = parsed.data.panel;
  return { ok: true, graph };
}

/** 校验工作流名称。空白与超长分别返回可读原因。 */
export function parseWorkflowName(
  raw: unknown,
): { ok: true; name: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') return { ok: false, message: GRAPH_NAME_MESSAGE };
  const name = raw.trim();
  if (!name) return { ok: false, message: GRAPH_NAME_MESSAGE };
  if (name.length > WORKFLOW_NAME_MAX) return { ok: false, message: GRAPH_NAME_TOO_LONG_MESSAGE };
  return { ok: true, name };
}
