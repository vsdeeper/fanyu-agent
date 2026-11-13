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

import {
  abandonPausedRuns,
  createWorkflowRun,
  getLatestWorkflowRun,
  getWorkflowRun,
  updateWorkflowRun,
} from './runs';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;
const NOW = '2020-01-01T00:00:00.000Z';

function insertWorkflow(id: string): void {
  sqlite()
    .prepare(
      'INSERT INTO workflows (id, name, graph, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(id, id, '{}', NOW, NOW);
}

function touch(id: string, updatedAt: string): void {
  sqlite().prepare('UPDATE workflow_runs SET updated_at = ? WHERE id = ?').run(updatedAt, id);
}

beforeEach(() => {
  sqlite().exec('DELETE FROM workflow_runs; DELETE FROM workflows;');
  insertWorkflow('wf-1');
  insertWorkflow('wf-2');
});

describe('运行记录 JSON', () => {
  it('写入后按原样读回，并保留节点产出的键顺序', () => {
    const run = createWorkflowRun({
      workflowId: 'wf-1',
      status: 'paused',
      inputs: { topic: '茶' },
      nodeOutputs: { start: { topic: '茶' }, llm: { text: '正文' } },
      pausedNodeId: 'confirm',
    });

    const loaded = getWorkflowRun(run.id);
    expect(loaded).toMatchObject({
      id: run.id,
      workflowId: 'wf-1',
      status: 'paused',
      inputs: { topic: '茶' },
      nodeOutputs: { start: { topic: '茶' }, llm: { text: '正文' } },
      pausedNodeId: 'confirm',
    });
    expect(Object.keys(loaded?.nodeOutputs ?? {})).toEqual(['start', 'llm']);
    expect(getWorkflowRun('missing')).toBeNull();
  });

  it('输入、产出或状态不合法时返回 null', () => {
    const run = createWorkflowRun({
      workflowId: 'wf-1',
      status: 'done',
      inputs: { topic: '茶' },
      nodeOutputs: { llm: { text: '正文' } },
      pausedNodeId: null,
    });

    sqlite().prepare('UPDATE workflow_runs SET inputs = ? WHERE id = ?').run('[]', run.id);
    expect(getWorkflowRun(run.id)).toBeNull();

    sqlite()
      .prepare('UPDATE workflow_runs SET inputs = ?, node_outputs = ? WHERE id = ?')
      .run('{"a":1}', '{}', run.id);
    expect(getWorkflowRun(run.id)).toBeNull();

    sqlite()
      .prepare('UPDATE workflow_runs SET inputs = ?, node_outputs = ? WHERE id = ?')
      .run('{}', '{"n":{"text":1}}', run.id);
    expect(getWorkflowRun(run.id)).toBeNull();

    sqlite()
      .prepare('UPDATE workflow_runs SET inputs = ?, node_outputs = ?, status = ? WHERE id = ?')
      .run('{}', '{}', 'running', run.id);
    expect(getWorkflowRun(run.id)).toBeNull();

    sqlite().prepare('UPDATE workflow_runs SET node_outputs = ? WHERE id = ?').run('{', run.id);
    expect(getWorkflowRun(run.id)).toBeNull();
  });

  it('最近一次有效运行跳过被顶掉的暂停', () => {
    const done = createWorkflowRun({
      workflowId: 'wf-1',
      status: 'done',
      inputs: {},
      nodeOutputs: {},
      pausedNodeId: null,
    });
    const paused = createWorkflowRun({
      workflowId: 'wf-1',
      status: 'paused',
      inputs: { topic: '茶' },
      nodeOutputs: { llm: { text: '待确认' } },
      pausedNodeId: 'confirm',
    });
    const other = createWorkflowRun({
      workflowId: 'wf-2',
      status: 'paused',
      inputs: {},
      nodeOutputs: {},
      pausedNodeId: 'confirm',
    });
    touch(done.id, '2020-01-01T00:00:00.000Z');
    touch(paused.id, '2021-01-01T00:00:00.000Z');

    expect(getLatestWorkflowRun('wf-1')?.id).toBe(paused.id);

    abandonPausedRuns('wf-1');
    expect(getWorkflowRun(paused.id)).toMatchObject({ status: 'abandoned', pausedNodeId: null });
    expect(getWorkflowRun(other.id)?.status).toBe('paused');
    expect(getLatestWorkflowRun('wf-1')?.id).toBe(done.id);

    abandonPausedRuns('wf-2');
    expect(getLatestWorkflowRun('wf-2')).toBeNull();
  });

  it('更新运行状态和暂停节点', () => {
    const run = createWorkflowRun({
      workflowId: 'wf-1',
      status: 'paused',
      inputs: { topic: '茶' },
      nodeOutputs: { llm: { text: '一' } },
      pausedNodeId: 'confirm',
    });
    updateWorkflowRun(run.id, {
      status: 'done',
      nodeOutputs: { llm: { text: '一' }, end: { result: '好' } },
      pausedNodeId: null,
    });
    expect(getWorkflowRun(run.id)).toMatchObject({
      status: 'done',
      pausedNodeId: null,
      inputs: { topic: '茶' },
      nodeOutputs: { llm: { text: '一' }, end: { result: '好' } },
    });
  });
});
