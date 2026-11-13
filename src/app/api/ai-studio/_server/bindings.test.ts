import type BetterSqlite3 from 'better-sqlite3';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const holders = vi.hoisted(() => ({
  sqlite: null as unknown,
  db: null as unknown,
}));

vi.mock('@/lib/db/client', async () => {
  const { createMemoryDb } = await import('../../../../../test/helpers/memory-db');
  if (!holders.sqlite) {
    const memory = createMemoryDb();
    holders.sqlite = memory.sqlite;
    holders.db = memory.db;
  }
  return { getDb: () => holders.db };
});

import { WORKFLOW_BOUND_MESSAGE } from '@/app/api/workflow/_shared/constants';
import {
  assertWorkflowMutable,
  isWorkflowBound,
  listBoundWorkflowIds,
  WorkflowBoundError,
} from './bindings';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;
const NOW = '2020-01-01T00:00:00.000Z';

function insertWorkflow(id: string): void {
  sqlite()
    .prepare(
      'INSERT INTO workflows (id, name, graph, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(id, id, '{}', NOW, NOW);
}

function insertStudio(id: string, workflowId: string): void {
  sqlite()
    .prepare(
      'INSERT INTO ai_studios (id, name, workflow_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(id, id, workflowId, NOW, NOW);
}

beforeEach(() => {
  sqlite().exec('DELETE FROM ai_studios; DELETE FROM workflows;');
});

describe('工作流绑定', () => {
  it('没有工作室时可以修改', () => {
    insertWorkflow('wf-1');
    expect(isWorkflowBound('wf-1')).toBe(false);
    expect(listBoundWorkflowIds()).toEqual(new Set());
    expect(() => assertWorkflowMutable('wf-1')).not.toThrow();
  });

  it('被工作室绑定时拒绝修改', () => {
    insertWorkflow('wf-1');
    insertWorkflow('wf-2');
    insertStudio('studio-1', 'wf-1');

    expect(isWorkflowBound('wf-1')).toBe(true);
    expect(isWorkflowBound('wf-2')).toBe(false);
    expect(listBoundWorkflowIds()).toEqual(new Set(['wf-1']));
    expect(() => assertWorkflowMutable('wf-1')).toThrow(WorkflowBoundError);
    expect(() => assertWorkflowMutable('wf-1')).toThrow(WORKFLOW_BOUND_MESSAGE);
    expect(() => assertWorkflowMutable('wf-2')).not.toThrow();
  });

  it('多条工作室各自的工作流都算绑定', () => {
    insertWorkflow('wf-1');
    insertWorkflow('wf-2');
    insertStudio('studio-1', 'wf-1');
    insertStudio('studio-2', 'wf-2');
    expect(listBoundWorkflowIds()).toEqual(new Set(['wf-1', 'wf-2']));
  });
});
