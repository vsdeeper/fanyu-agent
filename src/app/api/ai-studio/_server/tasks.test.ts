import type BetterSqlite3 from 'better-sqlite3';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  return { getDb: () => holders.db, getDataDir: () => holders.dataDir };
});

import { AI_STUDIO_INTERRUPTED_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import type { NodeOutputMap } from '@/app/api/workflow/_shared/types';
import { releaseTaskRun, tryRegisterTaskRun } from './live';
import {
  beginTaskRun,
  createTask,
  deleteTask,
  getTask,
  listTaskIdsByStudio,
  listTasks,
  settleTaskRun,
  stopTaskRun,
  updateTaskInputs,
  writeTaskProgress,
} from './tasks';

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
  holders.dataDir = mkdtempSync(join(tmpdir(), 'fanyu-task-'));
  clearLiveRuns();
  sqlite().exec('DELETE FROM ai_studio_tasks; DELETE FROM ai_studios; DELETE FROM workflows;');
  insertWorkflow('wf-1');
  insertStudio('studio-1', 'wf-1');
  insertStudio('studio-2', 'wf-1');
});

describe('任务列表与草稿', () => {
  it('新建任务是空闲的，输入和产出都为空', () => {
    const task = createTask('studio-1', '第一篇');
    expect(task).toMatchObject({
      studioId: 'studio-1',
      name: '第一篇',
      status: 'idle',
      inputs: {},
      nodeOutputs: {},
      pausedNodeId: null,
      activeNodeId: null,
      error: null,
    });
    expect(getTask(task.id)?.id).toBe(task.id);
    expect(getTask('missing')).toBeNull();
  });

  it('按更新时间倒序，且只列出该工作室的任务', () => {
    const first = createTask('studio-1', '甲');
    const second = createTask('studio-1', '乙');
    const other = createTask('studio-2', '丙');
    sqlite()
      .prepare('UPDATE ai_studio_tasks SET updated_at = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', first.id);
    sqlite()
      .prepare('UPDATE ai_studio_tasks SET updated_at = ? WHERE id = ?')
      .run('2021-01-01T00:00:00.000Z', second.id);

    expect(listTasks('studio-1').map((item) => item.id)).toEqual([second.id, first.id]);
    expect(listTasks('studio-2').map((item) => item.id)).toEqual([other.id]);
    expect(listTaskIdsByStudio('studio-1').sort()).toEqual([first.id, second.id].sort());
  });

  it('没在跑时可以改输入，不存在时返回 false', () => {
    const task = createTask('studio-1', '甲');
    expect(updateTaskInputs(task.id, { topic: '新主题' })).toBe(true);
    expect(getTask(task.id)?.inputs).toEqual({ topic: '新主题' });
    expect(updateTaskInputs('missing', { topic: 'x' })).toBe(false);
    expect(deleteTask(task.id)).toBe(true);
    expect(deleteTask(task.id)).toBe(false);
    expect(getTask(task.id)).toBeNull();
  });

  it('从头跑会删掉不再保留的朗读文件，删任务时清掉剩余音频', () => {
    const task = createTask('studio-1', '甲');
    const audioDir = join(holders.dataDir, 'workflow', 'audio');
    mkdirSync(audioDir, { recursive: true });
    writeFileSync(join(audioDir, 'old.wav'), Buffer.from([1]));
    writeFileSync(join(audioDir, 'keep.wav'), Buffer.from([2]));
    beginTaskRun(task.id, {
      nodeOutputs: {
        a: { url: '/api/workflow/audio/old' },
        b: { url: '/api/workflow/audio/keep' },
      },
    });
    expect(tryRegisterTaskRun(task.id)).toBeInstanceOf(AbortController);
    expect(
      beginTaskRun(task.id, {
        nodeOutputs: { b: { url: '/api/workflow/audio/keep' } },
      }),
    ).toBe(true);
    expect(existsSync(join(audioDir, 'old.wav'))).toBe(false);
    expect(existsSync(join(audioDir, 'keep.wav'))).toBe(true);
    expect(deleteTask(task.id)).toBe(true);
    expect(existsSync(join(audioDir, 'keep.wav'))).toBe(false);
  });
});

describe('运行中的写入', () => {
  it('进程重启后仍标着运行中的任务会被记成中断', () => {
    const task = createTask('studio-1', '甲');
    expect(
      beginTaskRun(task.id, { inputs: { topic: '茶' }, nodeOutputs: { llm: { text: '半' } } }),
    ).toBe(true);

    const interrupted = getTask(task.id);
    expect(interrupted).toMatchObject({
      status: 'failed',
      error: AI_STUDIO_INTERRUPTED_MESSAGE,
      activeNodeId: null,
      inputs: { topic: '茶' },
    });
    expect(listTasks('studio-1')[0]).toMatchObject({
      id: task.id,
      status: 'failed',
    });
  });

  it('本进程仍登记着的运行不会被记成中断', () => {
    const task = createTask('studio-1', '甲');
    beginTaskRun(task.id, { nodeOutputs: {} });
    expect(tryRegisterTaskRun(task.id)).toBeInstanceOf(AbortController);
    expect(getTask(task.id)?.status).toBe('running');
  });

  it('只有运行中才能写进度、结算和停止', () => {
    const task = createTask('studio-1', '甲');
    const outputs: NodeOutputMap = { llm: { text: '正文' } };
    expect(writeTaskProgress(task.id, outputs, 'llm')).toBe(false);
    expect(
      settleTaskRun(task.id, {
        status: 'paused',
        nodeOutputs: outputs,
        pausedNodeId: 'confirm',
        error: null,
      }),
    ).toBe(false);
    expect(stopTaskRun(task.id)).toBe(false);
    expect(beginTaskRun('missing', { nodeOutputs: {} })).toBe(false);

    beginTaskRun(task.id, { nodeOutputs: {} });
    tryRegisterTaskRun(task.id);
    expect(updateTaskInputs(task.id, { topic: '不能改' })).toBe(false);
    expect(writeTaskProgress(task.id, outputs, 'llm')).toBe(true);
    expect(getTask(task.id)).toMatchObject({
      status: 'running',
      activeNodeId: 'llm',
      nodeOutputs: outputs,
    });

    expect(
      settleTaskRun(task.id, {
        status: 'paused',
        nodeOutputs: outputs,
        pausedNodeId: 'confirm',
        error: null,
      }),
    ).toBe(true);
    expect(getTask(task.id)).toMatchObject({
      status: 'paused',
      pausedNodeId: 'confirm',
      activeNodeId: null,
      error: null,
      nodeOutputs: outputs,
    });
    expect(writeTaskProgress(task.id, outputs, 'llm')).toBe(false);
    expect(stopTaskRun(task.id)).toBe(false);
  });

  it('停止后不再接受结算覆盖', () => {
    const task = createTask('studio-1', '甲');
    beginTaskRun(task.id, { nodeOutputs: { start: { input: '留' } } });
    tryRegisterTaskRun(task.id);
    expect(stopTaskRun(task.id)).toBe(true);
    expect(
      settleTaskRun(task.id, {
        status: 'failed',
        nodeOutputs: { llm: { text: '不该覆盖' } },
        pausedNodeId: null,
        error: '失败',
      }),
    ).toBe(false);
    expect(getTask(task.id)).toMatchObject({
      status: 'stopped',
      error: null,
      activeNodeId: null,
      nodeOutputs: { start: { input: '留' } },
    });
  });
});

describe('损坏的落库 JSON', () => {
  it('输入或产出无法解析时读取返回 null，列表跳过该行', () => {
    const task = createTask('studio-1', '甲');
    sqlite()
      .prepare('UPDATE ai_studio_tasks SET inputs = ? WHERE id = ?')
      .run('{"topic":1}', task.id);
    expect(getTask(task.id)).toBeNull();
    expect(listTasks('studio-1')).toEqual([]);
    expect(listTaskIdsByStudio('studio-1')).toEqual([task.id]);

    sqlite()
      .prepare('UPDATE ai_studio_tasks SET inputs = ?, node_outputs = ? WHERE id = ?')
      .run('{}', '[]', task.id);
    expect(getTask(task.id)).toBeNull();

    sqlite()
      .prepare('UPDATE ai_studio_tasks SET node_outputs = ?, status = ? WHERE id = ?')
      .run('{}', 'bogus', task.id);
    expect(getTask(task.id)).toBeNull();
  });
});
