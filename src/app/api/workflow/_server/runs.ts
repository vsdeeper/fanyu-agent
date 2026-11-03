import 'server-only';

import { generateId } from 'ai';
import { and, desc, eq, ne } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { workflowRuns } from '@/lib/db/schema';
import type { NodeOutputMap } from '../_shared/types';

export type WorkflowRunStatus = 'paused' | 'done' | 'abandoned' | 'failed';

export type WorkflowRunRecord = {
  id: string;
  workflowId: string;
  status: WorkflowRunStatus;
  inputs: Record<string, string>;
  nodeOutputs: NodeOutputMap;
  pausedNodeId: string | null;
  createdAt: string;
  updatedAt: string;
};

const STATUSES: readonly WorkflowRunStatus[] = ['paused', 'done', 'abandoned', 'failed'];

function isStatus(value: string): value is WorkflowRunStatus {
  return STATUSES.some((status) => status === value);
}

function readStringRecord(raw: string): Record<string, string> | null {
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

function readNodeOutputs(raw: string): NodeOutputMap | null {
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

function toRecord(row: typeof workflowRuns.$inferSelect): WorkflowRunRecord | null {
  if (!isStatus(row.status)) return null;
  const inputs = readStringRecord(row.inputs);
  const nodeOutputs = readNodeOutputs(row.nodeOutputs);
  if (!inputs || !nodeOutputs) return null;
  return {
    id: row.id,
    workflowId: row.workflowId,
    status: row.status,
    inputs,
    nodeOutputs,
    pausedNodeId: row.pausedNodeId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * 同一工作流最近一次仍有效的运行。
 * 跳过 abandoned：那是新开运行时被顶掉的旧暂停，不能当作上次结果。
 */
export function getLatestWorkflowRun(workflowId: string): WorkflowRunRecord | null {
  const row = getDb()
    .select()
    .from(workflowRuns)
    .where(and(eq(workflowRuns.workflowId, workflowId), ne(workflowRuns.status, 'abandoned')))
    .orderBy(desc(workflowRuns.updatedAt))
    .limit(1)
    .get();
  if (!row) return null;
  return toRecord(row);
}

/** 读取一条运行记录。不存在或内容损坏时返回 null。 */
export function getWorkflowRun(id: string): WorkflowRunRecord | null {
  const row = getDb().select().from(workflowRuns).where(eq(workflowRuns.id, id)).get();
  if (!row) return null;
  return toRecord(row);
}

/**
 * 新建一条运行记录。
 * inputs 是开始节点填写的文本，nodeOutputs 是已经跑完的节点。
 */
export function createWorkflowRun(input: {
  workflowId: string;
  status: WorkflowRunStatus;
  inputs: Record<string, string>;
  nodeOutputs: NodeOutputMap;
  pausedNodeId: string | null;
}): WorkflowRunRecord {
  const now = new Date().toISOString();
  const id = generateId();
  getDb()
    .insert(workflowRuns)
    .values({
      id,
      workflowId: input.workflowId,
      status: input.status,
      inputs: JSON.stringify(input.inputs),
      nodeOutputs: JSON.stringify(input.nodeOutputs),
      pausedNodeId: input.pausedNodeId,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return {
    id,
    workflowId: input.workflowId,
    status: input.status,
    inputs: input.inputs,
    nodeOutputs: input.nodeOutputs,
    pausedNodeId: input.pausedNodeId,
    createdAt: now,
    updatedAt: now,
  };
}

/** 更新运行状态和已完成节点的输出。 */
export function updateWorkflowRun(
  id: string,
  patch: {
    status: WorkflowRunStatus;
    nodeOutputs: NodeOutputMap;
    pausedNodeId: string | null;
  },
): void {
  getDb()
    .update(workflowRuns)
    .set({
      status: patch.status,
      nodeOutputs: JSON.stringify(patch.nodeOutputs),
      pausedNodeId: patch.pausedNodeId,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(workflowRuns.id, id))
    .run();
}

/** 同一工作流上新开一次运行时，把还停着的旧记录标成结束，避免再从旧的确认点继续。 */
export function abandonPausedRuns(workflowId: string): void {
  getDb()
    .update(workflowRuns)
    .set({
      status: 'abandoned',
      pausedNodeId: null,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(workflowRuns.workflowId, workflowId), eq(workflowRuns.status, 'paused')))
    .run();
}
