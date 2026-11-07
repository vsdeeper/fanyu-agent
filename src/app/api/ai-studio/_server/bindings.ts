import 'server-only';

import { eq } from 'drizzle-orm';
import { WORKFLOW_BOUND_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { getDb } from '@/lib/db/client';
import { aiStudios } from '@/lib/db/schema';

export class WorkflowBoundError extends Error {
  constructor() {
    super(WORKFLOW_BOUND_MESSAGE);
    this.name = 'WorkflowBoundError';
  }
}

/** 这条工作流是否还被某个 AI 工作室绑着。 */
export function isWorkflowBound(workflowId: string): boolean {
  const row = getDb()
    .select({ id: aiStudios.id })
    .from(aiStudios)
    .where(eq(aiStudios.workflowId, workflowId))
    .get();
  return Boolean(row);
}

/** 当前仍被绑定的工作流 id。 */
export function listBoundWorkflowIds(): Set<string> {
  const rows = getDb().select({ workflowId: aiStudios.workflowId }).from(aiStudios).all();
  return new Set(rows.map((row) => row.workflowId));
}

/** 仍有绑定时抛出 WorkflowBoundError，调用方据此拒绝修改和删除。 */
export function assertWorkflowMutable(workflowId: string): void {
  if (isWorkflowBound(workflowId)) throw new WorkflowBoundError();
}
