import type BetterSqlite3 from 'better-sqlite3';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server/stop-on-signal', () => ({
  onProcessSignal: vi.fn(),
}));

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
  if (!holders.dataDir) {
    holders.dataDir = mkdtempSync(join(tmpdir(), 'fanyu-audio-fb-'));
  }
  return { getDb: () => holders.db, getDataDir: () => holders.dataDir };
});

import { releaseTaskRun, tryRegisterTaskRun } from './live';
import {
  AiStudioNotFoundError,
  AiStudioWorkflowMissingError,
  createStudio,
  deleteStudio,
  getStudio,
  listStudios,
} from './studios';
import { beginTaskRun, createTask, getTask } from './tasks';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;
const NOW = '2020-01-01T00:00:00.000Z';

function clearLiveRuns(): void {
  const g = globalThis as {
    __aiAgentAiStudioRuns?: { runs: Map<string, { controller: AbortController }> };
  };
  const runs = g.__aiAgentAiStudioRuns?.runs;
  if (!runs) return;
  for (const id of [...runs.keys()]) releaseTaskRun(id);
}

function insertWorkflow(id: string, name: string): void {
  sqlite()
    .prepare(
      'INSERT INTO workflows (id, name, graph, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(id, name, '{}', NOW, NOW);
}

beforeEach(() => {
  clearLiveRuns();
  sqlite().exec('DELETE FROM ai_studio_tasks; DELETE FROM ai_studios; DELETE FROM workflows;');
});

describe('工作室', () => {
  it('工作流不存在时不能新建', () => {
    expect(() => createStudio('内容', 'missing')).toThrow(AiStudioWorkflowMissingError);
    expect(listStudios()).toEqual([]);
    expect(getStudio('missing')).toBeNull();
  });

  it('新建后能读到绑定的工作流名称，并按更新时间倒序', () => {
    insertWorkflow('wf-1', '流程甲');
    insertWorkflow('wf-2', '流程乙');
    const first = createStudio('工作室甲', 'wf-1');
    const second = createStudio('工作室乙', 'wf-2');
    sqlite()
      .prepare('UPDATE ai_studios SET updated_at = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', first.id);

    expect(getStudio(first.id)).toMatchObject({
      id: first.id,
      name: '工作室甲',
      workflowId: 'wf-1',
      workflowName: '流程甲',
    });
    expect(listStudios().map((item) => item.id)).toEqual([second.id, first.id]);
  });

  it('删除不存在的工作室会抛出', () => {
    expect(() => deleteStudio('missing')).toThrow(AiStudioNotFoundError);
  });

  it('删除时先停掉运行中的任务，任务随工作室一起消失', () => {
    insertWorkflow('wf-1', '流程甲');
    const studio = createStudio('工作室', 'wf-1');
    const task = createTask(studio.id, '生产');
    beginTaskRun(task.id, { nodeOutputs: { llm: { text: '半' } } });
    const controller = tryRegisterTaskRun(task.id);

    deleteStudio(studio.id);

    expect(controller?.signal.aborted).toBe(true);
    expect(getStudio(studio.id)).toBeNull();
    expect(getTask(task.id)).toBeNull();
    expect(listStudios()).toEqual([]);
  });
});
