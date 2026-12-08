import 'server-only';

import { generateId } from 'ai';
import { desc, eq } from 'drizzle-orm';
import { assertWorkflowMutable } from '@/app/api/ai-studio/_server/bindings';
import { getDb } from '@/lib/db/client';
import { workflows } from '@/lib/db/schema';
import { DEFAULT_WORKFLOW_NAME, WORKFLOW_NOT_FOUND_MESSAGE } from '../_shared/constants';
import { createDefaultGraph } from '../_shared/default-graph';
import { parseWorkflowGraph } from '../_shared/parse-graph';
import type { WorkflowDetail, WorkflowGraph, WorkflowListItem } from '../_shared/types';
import { clearWorkflowRunsAndAudio } from './runs';

type StoredWorkflowDetail = Omit<WorkflowDetail, 'bound'>;
type StoredWorkflowListItem = Omit<WorkflowListItem, 'bound'>;

export class WorkflowNameConflictError extends Error {
  constructor() {
    super('名称已存在');
    this.name = 'WorkflowNameConflictError';
  }
}

export class WorkflowNotFoundError extends Error {
  constructor() {
    super(WORKFLOW_NOT_FOUND_MESSAGE);
    this.name = 'WorkflowNotFoundError';
  }
}

function readGraph(raw: string): WorkflowGraph {
  let json: unknown;
  try {
    json = JSON.parse(raw) as unknown;
  } catch {
    throw new Error('workflow graph json');
  }
  const parsed = parseWorkflowGraph(json);
  if (!parsed.ok) throw new Error('workflow graph invalid');
  return parsed.graph;
}

function toDetail(row: typeof workflows.$inferSelect): StoredWorkflowDetail {
  return {
    id: row.id,
    name: row.name,
    graph: readGraph(row.graph),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function nameTaken(name: string, exceptId?: string): boolean {
  const row = getDb()
    .select({ id: workflows.id })
    .from(workflows)
    .where(eq(workflows.name, name))
    .get();
  if (!row) return false;
  return row.id !== exceptId;
}

function nextDefaultName(): string {
  const rows = getDb().select({ name: workflows.name }).from(workflows).all();
  const names = new Set(rows.map((row) => row.name));
  if (!names.has(DEFAULT_WORKFLOW_NAME)) return DEFAULT_WORKFLOW_NAME;
  let index = 2;
  while (names.has(`${DEFAULT_WORKFLOW_NAME} ${index}`)) index += 1;
  return `${DEFAULT_WORKFLOW_NAME} ${index}`;
}

/**
 * 按更新时间倒序列出工作流，不含图。
 * name 非空时按名称包含匹配，不区分大小写。
 */
export function listWorkflows(name?: string): StoredWorkflowListItem[] {
  const rows = getDb()
    .select({ id: workflows.id, name: workflows.name, updatedAt: workflows.updatedAt })
    .from(workflows)
    .orderBy(desc(workflows.updatedAt))
    .all();
  const keyword = name?.trim().toLocaleLowerCase();
  if (!keyword) return rows;
  return rows.filter((row) => row.name.toLocaleLowerCase().includes(keyword));
}

/** 读取一条工作流。不存在或图损坏时返回 null。 */
export function getWorkflow(id: string): StoredWorkflowDetail | null {
  const row = getDb().select().from(workflows).where(eq(workflows.id, id)).get();
  if (!row) return null;
  try {
    return toDetail(row);
  } catch (err) {
    console.error('[workflow] read graph failed', err);
    return null;
  }
}

/** 新建工作流。未传名称时自动用「未命名工作流」，重名则加序号。传入的名称须已通过校验。 */
export function createWorkflow(requestedName?: string): StoredWorkflowDetail {
  const name = requestedName ?? nextDefaultName();
  if (nameTaken(name)) throw new WorkflowNameConflictError();

  const now = new Date().toISOString();
  const id = generateId();
  const graph = createDefaultGraph();
  try {
    getDb()
      .insert(workflows)
      .values({
        id,
        name,
        graph: JSON.stringify(graph),
        createdAt: now,
        updatedAt: now,
      })
      .run();
  } catch (err) {
    if (err instanceof Error && err.message.includes('UNIQUE'))
      throw new WorkflowNameConflictError();
    throw err;
  }
  const created = getWorkflow(id);
  if (!created) throw new WorkflowNotFoundError();
  return created;
}

/** 更新名称或图。仍被 AI 工作室绑定时抛出 WorkflowBoundError。名称冲突时抛出 WorkflowNameConflictError。 */
export function updateWorkflow(
  id: string,
  patch: { name?: string; graph?: WorkflowGraph },
): StoredWorkflowDetail {
  const current = getDb().select().from(workflows).where(eq(workflows.id, id)).get();
  if (!current) throw new WorkflowNotFoundError();
  assertWorkflowMutable(id);

  const name = patch.name === undefined ? current.name : patch.name;
  if (nameTaken(name, id)) throw new WorkflowNameConflictError();

  const graph = patch.graph === undefined ? current.graph : JSON.stringify(patch.graph);
  const now = new Date().toISOString();
  try {
    getDb()
      .update(workflows)
      .set({ name, graph, updatedAt: now })
      .where(eq(workflows.id, id))
      .run();
  } catch (err) {
    if (err instanceof Error && err.message.includes('UNIQUE'))
      throw new WorkflowNameConflictError();
    throw err;
  }

  const updated = getWorkflow(id);
  if (!updated) throw new WorkflowNotFoundError();
  return updated;
}

/** 删除工作流。仍被 AI 工作室绑定时抛出 WorkflowBoundError。不存在时抛出 WorkflowNotFoundError。 */
export function deleteWorkflow(id: string): void {
  const current = getDb()
    .select({ id: workflows.id })
    .from(workflows)
    .where(eq(workflows.id, id))
    .get();
  if (!current) throw new WorkflowNotFoundError();
  assertWorkflowMutable(id);
  clearWorkflowRunsAndAudio(id);
  getDb().delete(workflows).where(eq(workflows.id, id)).run();
}
