import type BetterSqlite3 from 'better-sqlite3';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const holders = vi.hoisted(() => ({
  sqlite: null as unknown,
  db: null as unknown,
  dataDir: '',
}));

vi.mock('@/lib/db/client', async () => {
  const { createMemoryDb } = await import('../../../../../test/helpers/memory-db');
  if (!holders.sqlite) {
    const memory = createMemoryDb();
    holders.sqlite = memory.sqlite;
    holders.db = memory.db;
  }
  return { getDb: () => holders.db, getDataDir: () => holders.dataDir || process.cwd() };
});

import { DEFAULT_WORKFLOW_NAME } from '@/app/api/workflow/_shared/constants';
import { WorkflowBoundError } from '@/app/api/ai-studio/_server/bindings';
import {
  createWorkflow,
  deleteWorkflow,
  getWorkflow,
  listWorkflows,
  updateWorkflow,
  WorkflowNameConflictError,
  WorkflowNotFoundError,
} from './store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function clearRows(): void {
  sqlite().exec('DELETE FROM ai_studios; DELETE FROM workflow_runs; DELETE FROM workflows;');
}

function bind(workflowId: string, studioId = 'studio-1'): void {
  const now = '2020-01-01T00:00:00.000Z';
  sqlite()
    .prepare(
      'INSERT INTO ai_studios (id, name, workflow_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(studioId, '工作室', workflowId, now, now);
}

beforeEach(clearRows);

describe('工作流存储', () => {
  it('未传名称时用未命名工作流，重名则加序号', () => {
    const first = createWorkflow();
    const second = createWorkflow();
    expect(first.name).toBe(DEFAULT_WORKFLOW_NAME);
    expect(second.name).toBe(`${DEFAULT_WORKFLOW_NAME} 2`);
    expect(first.graph.nodes.some((node) => node.data.kind === 'start')).toBe(true);
  });

  it('名称冲突时拒绝新建和改名', () => {
    createWorkflow('甲');
    const other = createWorkflow('乙');
    expect(() => createWorkflow('甲')).toThrow(WorkflowNameConflictError);
    expect(() => updateWorkflow(other.id, { name: '甲' })).toThrow(WorkflowNameConflictError);
    expect(getWorkflow(other.id)?.name).toBe('乙');
  });

  it('可以改名和改图，列表按更新时间倒序并按名称包含筛选', () => {
    const older = createWorkflow('其他');
    const newer = createWorkflow('AlphaFlow');
    sqlite()
      .prepare('UPDATE workflows SET updated_at = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', older.id);
    sqlite()
      .prepare('UPDATE workflows SET updated_at = ? WHERE id = ?')
      .run('2021-01-01T00:00:00.000Z', newer.id);

    expect(listWorkflows().map((item) => item.name)).toEqual(['AlphaFlow', '其他']);
    expect(listWorkflows()[0]).not.toHaveProperty('graph');
    expect(listWorkflows('alpha').map((item) => item.name)).toEqual(['AlphaFlow']);
    expect(
      listWorkflows('  ')
        .map((item) => item.id)
        .sort(),
    ).toEqual([older.id, newer.id].sort());

    const graph = structuredClone(newer.graph);
    const llm = graph.nodes.find((node) => node.id === 'llm');
    if (llm && llm.data.kind === 'llm') llm.data.title = '改过的模型';
    const updated = updateWorkflow(newer.id, { name: 'AlphaFlow', graph });
    expect(updated.name).toBe('AlphaFlow');
    expect(updated.graph.nodes.find((node) => node.id === 'llm')?.data.title).toBe('改过的模型');
  });

  it('被 AI 工作室绑定时拒绝修改和删除', () => {
    const workflow = createWorkflow('被绑定');
    bind(workflow.id);
    expect(() => updateWorkflow(workflow.id, { name: '改名' })).toThrow(WorkflowBoundError);
    expect(() => deleteWorkflow(workflow.id)).toThrow(WorkflowBoundError);
    expect(getWorkflow(workflow.id)?.name).toBe('被绑定');

    sqlite().prepare('DELETE FROM ai_studios WHERE workflow_id = ?').run(workflow.id);
    expect(updateWorkflow(workflow.id, { name: '解开了' }).name).toBe('解开了');
    deleteWorkflow(workflow.id);
    expect(getWorkflow(workflow.id)).toBeNull();
  });

  it('不存在时修改和删除都会抛出', () => {
    expect(() => updateWorkflow('missing', { name: 'x' })).toThrow(WorkflowNotFoundError);
    expect(() => deleteWorkflow('missing')).toThrow(WorkflowNotFoundError);
    expect(getWorkflow('missing')).toBeNull();
  });

  it('图损坏时读取返回 null', () => {
    const workflow = createWorkflow('坏图');
    sqlite().prepare('UPDATE workflows SET graph = ? WHERE id = ?').run('{', workflow.id);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(getWorkflow(workflow.id)).toBeNull();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
