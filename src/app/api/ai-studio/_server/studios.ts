import 'server-only';

import { generateId } from 'ai';
import { desc, eq } from 'drizzle-orm';
import type { AiStudioListItem } from '@/app/api/ai-studio/_shared/types';
import { getDb } from '@/lib/db/client';
import { aiStudios, workflows } from '@/lib/db/schema';
import { abortTaskRun } from './live';
import { listTaskIdsByStudio, stopTaskRun } from './tasks';

export class AiStudioNotFoundError extends Error {
  constructor() {
    super('AI 工作室不存在');
    this.name = 'AiStudioNotFoundError';
  }
}

export class AiStudioWorkflowMissingError extends Error {
  constructor() {
    super('绑定的工作流不存在');
    this.name = 'AiStudioWorkflowMissingError';
  }
}

function selectStudio() {
  return getDb()
    .select({
      id: aiStudios.id,
      name: aiStudios.name,
      workflowId: aiStudios.workflowId,
      workflowName: workflows.name,
      createdAt: aiStudios.createdAt,
      updatedAt: aiStudios.updatedAt,
    })
    .from(aiStudios)
    .innerJoin(workflows, eq(aiStudios.workflowId, workflows.id));
}

/** 按更新时间倒序列出工作室，带上绑定的工作流名称。 */
export function listStudios(): AiStudioListItem[] {
  return selectStudio().orderBy(desc(aiStudios.updatedAt)).all();
}

/** 读取一条工作室。不存在时返回 null。 */
export function getStudio(id: string): AiStudioListItem | null {
  return selectStudio().where(eq(aiStudios.id, id)).get() ?? null;
}

/**
 * 新建工作室并绑定一条已有工作流。
 * 工作流不存在时抛出 AiStudioWorkflowMissingError。
 */
export function createStudio(name: string, workflowId: string): AiStudioListItem {
  const workflow = getDb()
    .select({ id: workflows.id })
    .from(workflows)
    .where(eq(workflows.id, workflowId))
    .get();
  if (!workflow) throw new AiStudioWorkflowMissingError();

  const now = new Date().toISOString();
  const id = generateId();
  getDb().insert(aiStudios).values({ id, name, workflowId, createdAt: now, updatedAt: now }).run();
  const created = getStudio(id);
  if (!created) throw new AiStudioNotFoundError();
  return created;
}

/**
 * 删除工作室。进行中的任务先中止，任务行随外键一起删掉，绑定随之解除。
 * 不存在时抛出 AiStudioNotFoundError。
 */
export function deleteStudio(id: string): void {
  const current = getDb()
    .select({ id: aiStudios.id })
    .from(aiStudios)
    .where(eq(aiStudios.id, id))
    .get();
  if (!current) throw new AiStudioNotFoundError();
  for (const taskId of listTaskIdsByStudio(id)) {
    stopTaskRun(taskId);
    abortTaskRun(taskId);
  }
  getDb().delete(aiStudios).where(eq(aiStudios.id, id)).run();
}
