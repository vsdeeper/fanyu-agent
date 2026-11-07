import 'server-only';

import type { NodeOutputMap } from '@/app/api/workflow/_shared/types';

/** 读字符串表。结构不对时返回 null。 */
export function readStringRecord(raw: string): Record<string, string> | null {
  try {
    const json = JSON.parse(raw) as unknown;
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const record: Record<string, string> = {};
    for (const [key, value] of Object.entries(json)) {
      if (typeof value !== 'string') return null;
      record[key] = value;
    }
    return record;
  } catch {
    return null;
  }
}

/** 读节点输出。键的顺序就是当时的执行顺序。 */
export function readNodeOutputs(raw: string): NodeOutputMap | null {
  try {
    const json = JSON.parse(raw) as unknown;
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    const outputs: NodeOutputMap = {};
    for (const [nodeId, value] of Object.entries(json)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      const fields: Record<string, string> = {};
      for (const [key, field] of Object.entries(value)) {
        if (typeof field !== 'string') return null;
        fields[key] = field;
      }
      outputs[nodeId] = fields;
    }
    return outputs;
  } catch {
    return null;
  }
}
