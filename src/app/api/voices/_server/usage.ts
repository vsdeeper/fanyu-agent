import 'server-only';

import type { SpeechVoiceWorkflow } from '@/app/api/voices/_shared/types';
import { getDb } from '@/lib/db/client';
import { workflows } from '@/lib/db/schema';

function voiceIdsInGraph(raw: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];
  const nodes = (parsed as { nodes?: unknown }).nodes;
  if (!Array.isArray(nodes)) return [];
  const ids: string[] = [];
  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    const data = (node as { data?: unknown }).data;
    if (!data || typeof data !== 'object') continue;
    const record = data as { kind?: unknown; voiceId?: unknown };
    if (record.kind !== 'voiceRead' || typeof record.voiceId !== 'string') continue;
    const voiceId = record.voiceId.trim();
    if (voiceId) ids.push(voiceId);
  }
  return ids;
}

function addWorkflow(
  map: Map<string, SpeechVoiceWorkflow[]>,
  voiceId: string,
  workflow: SpeechVoiceWorkflow,
): void {
  const list = map.get(voiceId) ?? [];
  if (list.some((item) => item.id === workflow.id)) return;
  list.push(workflow);
  map.set(voiceId, list);
}

/**
 * 每个供应商音色 id 对应哪些工作流。
 * 已保存的图都算。currentWorkflowId 上还没保存的选择也算进当前工作流。
 */
export function voiceWorkflows(
  draftVoiceIds: readonly string[] = [],
  currentWorkflowId?: string,
): Map<string, SpeechVoiceWorkflow[]> {
  const map = new Map<string, SpeechVoiceWorkflow[]>();
  const rows = getDb()
    .select({ id: workflows.id, name: workflows.name, graph: workflows.graph })
    .from(workflows)
    .all();
  let current: SpeechVoiceWorkflow | undefined;
  for (const row of rows) {
    const workflow = { id: row.id, name: row.name };
    if (currentWorkflowId && row.id === currentWorkflowId) current = workflow;
    for (const voiceId of voiceIdsInGraph(row.graph)) addWorkflow(map, voiceId, workflow);
  }
  if (current) {
    for (const id of draftVoiceIds) {
      const trimmed = id.trim();
      if (trimmed) addWorkflow(map, trimmed, current);
    }
  }
  return map;
}
