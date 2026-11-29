import 'server-only';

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

/**
 * 被声音朗读选中的供应商音色 id。
 * 已保存的工作流都算；draftVoiceIds 是当前画布上还没保存的选择。
 */
export function usedVoiceIds(draftVoiceIds: readonly string[] = []): Set<string> {
  const used = new Set<string>();
  for (const id of draftVoiceIds) {
    const trimmed = id.trim();
    if (trimmed) used.add(trimmed);
  }
  const rows = getDb().select({ graph: workflows.graph }).from(workflows).all();
  for (const row of rows) {
    for (const voiceId of voiceIdsInGraph(row.graph)) used.add(voiceId);
  }
  return used;
}
