import 'server-only';

import { generateId } from 'ai';
import { and, desc, eq, ne } from 'drizzle-orm';
import { AI_STUDIO_INTERRUPTED_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import type { AiStudioTaskListItem, AiStudioTaskStatus } from '@/app/api/ai-studio/_shared/types';
import { removeWorkflowAudioAssets } from '@/app/api/voices/_server/files';
import { collectWorkflowAudioAssetIds } from '@/app/api/workflow/_shared/audio-url';
import type { NodeOutputMap } from '@/app/api/workflow/_shared/types';
import { getDb } from '@/lib/db/client';
import { aiStudioTasks } from '@/lib/db/schema';
import { readNodeOutputs, readStringRecord } from './json';
import { isTaskRunRegistered } from './live';

const STATUSES: readonly AiStudioTaskStatus[] = [
  'idle',
  'running',
  'paused',
  'done',
  'stopped',
  'failed',
];

export type AiStudioTaskRecord = {
  id: string;
  studioId: string;
  name: string;
  status: AiStudioTaskStatus;
  inputs: Record<string, string>;
  nodeOutputs: NodeOutputMap;
  pausedNodeId: string | null;
  activeNodeId: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

function isStatus(value: string): value is AiStudioTaskStatus {
  return STATUSES.some((status) => status === value);
}

function toRecord(row: typeof aiStudioTasks.$inferSelect): AiStudioTaskRecord | null {
  if (!isStatus(row.status)) return null;
  const inputs = readStringRecord(row.inputs);
  const nodeOutputs = readNodeOutputs(row.nodeOutputs);
  if (!inputs || !nodeOutputs) return null;
  return {
    id: row.id,
    studioId: row.studioId,
    name: row.name,
    status: row.status,
    inputs,
    nodeOutputs,
    pausedNodeId: row.pausedNodeId,
    activeNodeId: row.activeNodeId,
    error: row.error,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * 进程重启后库里仍是 running、但本进程没有这次运行。
 * 就地标失败，避免使用页一直停在运行中。
 */
export function failInterruptedTask(taskId: string): void {
  if (isTaskRunRegistered(taskId)) return;
  getDb()
    .update(aiStudioTasks)
    .set({
      status: 'failed',
      activeNodeId: null,
      error: AI_STUDIO_INTERRUPTED_MESSAGE,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(aiStudioTasks.id, taskId), eq(aiStudioTasks.status, 'running')))
    .run();
}

function settleRow(row: typeof aiStudioTasks.$inferSelect): AiStudioTaskRecord | null {
  if (row.status === 'running') failInterruptedTask(row.id);
  if (row.status !== 'running') return toRecord(row);
  const next = getDb().select().from(aiStudioTasks).where(eq(aiStudioTasks.id, row.id)).get();
  return next ? toRecord(next) : null;
}

/** 该工作室下的任务 id，删除工作室时用来中止进行中的运行。 */
export function listTaskIdsByStudio(studioId: string): string[] {
  return getDb()
    .select({ id: aiStudioTasks.id })
    .from(aiStudioTasks)
    .where(eq(aiStudioTasks.studioId, studioId))
    .all()
    .map((row) => row.id);
}

/** 按更新时间倒序列出任务。进行中的孤儿会先标成失败。 */
export function listTasks(studioId: string): AiStudioTaskListItem[] {
  const rows = getDb()
    .select()
    .from(aiStudioTasks)
    .where(eq(aiStudioTasks.studioId, studioId))
    .orderBy(desc(aiStudioTasks.updatedAt))
    .all();
  const items: AiStudioTaskListItem[] = [];
  for (const row of rows) {
    const record = settleRow(row);
    if (!record) continue;
    items.push({
      id: record.id,
      name: record.name,
      status: record.status,
      updatedAt: record.updatedAt,
    });
  }
  return items;
}

/** 读取一条任务。不存在或内容损坏时返回 null。 */
export function getTask(id: string): AiStudioTaskRecord | null {
  const row = getDb().select().from(aiStudioTasks).where(eq(aiStudioTasks.id, id)).get();
  if (!row) return null;
  return settleRow(row);
}

/** 新建任务。输入先空着，到使用页再填。 */
export function createTask(studioId: string, name: string): AiStudioTaskRecord {
  const now = new Date().toISOString();
  const id = generateId();
  getDb()
    .insert(aiStudioTasks)
    .values({
      id,
      studioId,
      name,
      inputs: '{}',
      status: 'idle',
      nodeOutputs: '{}',
      pausedNodeId: null,
      activeNodeId: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const created = getTask(id);
  if (!created) throw new Error('ai studio task missing');
  return created;
}

/** 只更新输入草稿。调用方须先确认任务没在跑。不存在时返回 false。 */
export function updateTaskInputs(id: string, inputs: Record<string, string>): boolean {
  const result = getDb()
    .update(aiStudioTasks)
    .set({ inputs: JSON.stringify(inputs), updatedAt: new Date().toISOString() })
    .where(and(eq(aiStudioTasks.id, id), ne(aiStudioTasks.status, 'running')))
    .run();
  return result.changes > 0;
}

/** 删任务。不存在时返回 false。 */
/** 读任务当前 node_outputs，不触发运行中断结算。 */
function readTaskNodeOutputs(id: string): NodeOutputMap | null {
  const row = getDb().select().from(aiStudioTasks).where(eq(aiStudioTasks.id, id)).get();
  if (!row) return null;
  return readNodeOutputs(row.nodeOutputs);
}

export function deleteTask(id: string): boolean {
  const previous = readTaskNodeOutputs(id);
  if (!previous) return false;
  removeWorkflowAudioAssets(collectWorkflowAudioAssetIds(previous));
  const result = getDb().delete(aiStudioTasks).where(eq(aiStudioTasks.id, id)).run();
  return result.changes > 0;
}

/**
 * 把任务收成运行中，并写上这次要用的输入和已有产出。
 * 开始运行时产出清空；从确认继续时只留下该节点上游。
 * 覆盖前先删掉不再保留的朗读文件。
 */
export function beginTaskRun(
  id: string,
  input: { inputs?: Record<string, string>; nodeOutputs: NodeOutputMap },
): boolean {
  const previous = readTaskNodeOutputs(id);
  if (!previous) return false;
  const keptIds = new Set(collectWorkflowAudioAssetIds(input.nodeOutputs));
  const discarded = collectWorkflowAudioAssetIds(previous).filter(
    (assetId) => !keptIds.has(assetId),
  );
  removeWorkflowAudioAssets(discarded);
  const result = getDb()
    .update(aiStudioTasks)
    .set({
      status: 'running',
      ...(input.inputs ? { inputs: JSON.stringify(input.inputs) } : {}),
      nodeOutputs: JSON.stringify(input.nodeOutputs),
      pausedNodeId: null,
      activeNodeId: null,
      error: null,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(aiStudioTasks.id, id))
    .run();
  return result.changes > 0;
}

/**
 * 节点推进时落库。只有仍是 running 才写，停止已经落成终态后这里会失败。
 * 返回 false 时调用方应中止上游请求。
 */
export function writeTaskProgress(
  id: string,
  nodeOutputs: NodeOutputMap,
  activeNodeId: string | null,
): boolean {
  const result = getDb()
    .update(aiStudioTasks)
    .set({
      nodeOutputs: JSON.stringify(nodeOutputs),
      activeNodeId,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(aiStudioTasks.id, id), eq(aiStudioTasks.status, 'running')))
    .run();
  return result.changes > 0;
}

/** 跑完、暂停、停止或失败。已经不是 running 时不覆盖，避免和停止打架。 */
export function settleTaskRun(
  id: string,
  patch: {
    status: 'paused' | 'done' | 'stopped' | 'failed';
    nodeOutputs: NodeOutputMap;
    pausedNodeId: string | null;
    error: string | null;
  },
): boolean {
  const result = getDb()
    .update(aiStudioTasks)
    .set({
      status: patch.status,
      nodeOutputs: JSON.stringify(patch.nodeOutputs),
      pausedNodeId: patch.pausedNodeId,
      activeNodeId: null,
      error: patch.error,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(aiStudioTasks.id, id), eq(aiStudioTasks.status, 'running')))
    .run();
  return result.changes > 0;
}

/**
 * 用户停止：先把终态写成 stopped，再由调用方中止进程内的请求。
 * 已完成节点留在库里，进行中的正文不写。没在跑时返回 false。
 */
export function stopTaskRun(id: string): boolean {
  const result = getDb()
    .update(aiStudioTasks)
    .set({
      status: 'stopped',
      activeNodeId: null,
      error: null,
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(aiStudioTasks.id, id), eq(aiStudioTasks.status, 'running')))
    .run();
  return result.changes > 0;
}
