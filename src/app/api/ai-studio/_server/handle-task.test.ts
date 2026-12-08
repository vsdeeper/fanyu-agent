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

import { expectFail, expectOk } from '../../../../../test/helpers/api';
import {
  AI_STUDIO_INTERRUPTED_MESSAGE,
  AI_STUDIO_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_RUNNING_MESSAGE,
  AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
} from '@/app/api/ai-studio/_shared/constants';
import { ApiErrorCode } from '@/lib/server/api-response';
import { noteTaskRunText, releaseTaskRun, tryRegisterTaskRun } from './live';
import { handleDeleteTask, handleGetTask, handlePatchTask } from './handle-task';
import { createStudio } from './studios';
import { beginTaskRun, createTask, getTask } from './tasks';
import { createWorkflow } from '@/app/api/workflow/_server/store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function clearLiveRuns(): void {
  const g = globalThis as {
    __aiAgentAiStudioRuns?: { runs: Map<string, { controller: AbortController }> };
  };
  const runs = g.__aiAgentAiStudioRuns?.runs;
  if (!runs) return;
  for (const id of [...runs.keys()]) releaseTaskRun(id);
}

function post(body: unknown): Request {
  return new Request('https://example.test/task', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function postRaw(body: string): Request {
  return new Request('https://example.test/task', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

function seed() {
  const workflow = createWorkflow('任务流');
  const studio = createStudio('工作室', workflow.id);
  const task = createTask(studio.id, '任务');
  return { workflow, studio, task };
}

beforeEach(() => {
  clearLiveRuns();
  sqlite().exec(`
    DELETE FROM ai_studio_tasks;
    DELETE FROM ai_studios;
    DELETE FROM workflow_runs;
    DELETE FROM workflows;
  `);
});

describe('读取任务', () => {
  it('工作室、任务或工作流不存在时返回 404', async () => {
    const missingStudio = handleGetTask('missing', 'task');
    expect(await expectFail(missingStudio, ApiErrorCode.AI_STUDIO_NOT_FOUND, 404)).toBe(
      AI_STUDIO_NOT_FOUND_MESSAGE,
    );

    const { studio, workflow } = seed();
    const missingTask = handleGetTask(studio.id, 'missing');
    expect(await expectFail(missingTask, ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, 404)).toBe(
      AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
    );

    sqlite().prepare('UPDATE workflows SET graph = ? WHERE id = ?').run('{', workflow.id);
    const task = createTask(studio.id, '还有');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const missingWorkflow = handleGetTask(studio.id, task.id);
    expect(await expectFail(missingWorkflow, ApiErrorCode.WORKFLOW_NOT_FOUND, 404)).toBe(
      AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
    );
    error.mockRestore();
  });

  it('返回任务详情，运行中带上半截正文', async () => {
    const { studio, task } = seed();
    const idle = await expectOk<Record<string, unknown>>(handleGetTask(studio.id, task.id));
    expect(idle).toMatchObject({ id: task.id, status: 'idle', name: '任务', activeText: '' });

    beginTaskRun(task.id, { nodeOutputs: {} });
    tryRegisterTaskRun(task.id);
    noteTaskRunText(task.id, 'llm', '半截');
    const running = await expectOk<Record<string, unknown>>(handleGetTask(studio.id, task.id));
    expect(running).toMatchObject({ status: 'running', activeNodeId: 'llm', activeText: '半截' });
  });

  it('本进程没有登记的运行中任务会被记成中断', async () => {
    const { studio, task } = seed();
    beginTaskRun(task.id, { nodeOutputs: {} });
    const detail = await expectOk<{ status: string; error: string | null }>(
      handleGetTask(studio.id, task.id),
    );
    expect(detail).toMatchObject({ status: 'failed', error: AI_STUDIO_INTERRUPTED_MESSAGE });
  });
});

describe('保存输入与删除', () => {
  it('请求体无效时返回 400', async () => {
    const { studio, task } = seed();
    const broken = await handlePatchTask(studio.id, task.id, postRaw('not-json'));
    expect(await expectFail(broken, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
    const missing = await handlePatchTask(studio.id, task.id, post({ name: '任务' }));
    expect(await expectFail(missing, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
    const bad = await handlePatchTask(studio.id, task.id, post({ inputs: { topic: 1 } }));
    expect(await expectFail(bad, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
  });

  it('空闲时保存输入，运行中拒绝修改', async () => {
    const { studio, task } = seed();
    const saved = await handlePatchTask(studio.id, task.id, post({ inputs: { topic: '茶' } }));
    expect(await expectOk(saved)).toEqual({ id: task.id });
    expect(getTask(task.id)?.inputs).toEqual({ topic: '茶' });

    beginTaskRun(task.id, { nodeOutputs: {} });
    tryRegisterTaskRun(task.id);
    const running = await handlePatchTask(studio.id, task.id, post({ inputs: { topic: '改' } }));
    expect(await expectFail(running, ApiErrorCode.AI_STUDIO_TASK_RUNNING, 409)).toBe(
      AI_STUDIO_TASK_RUNNING_MESSAGE,
    );
    expect(getTask(task.id)?.inputs).toEqual({ topic: '茶' });
  });

  it('删除时先停掉运行，再删掉任务', async () => {
    const { studio, task } = seed();
    beginTaskRun(task.id, { nodeOutputs: {} });
    const controller = tryRegisterTaskRun(task.id);
    const res = handleDeleteTask(studio.id, task.id);
    expect(await expectOk(res)).toBeNull();
    expect(controller?.signal.aborted).toBe(true);
    expect(getTask(task.id)).toBeNull();
    expect(
      await expectFail(
        handleDeleteTask(studio.id, task.id),
        ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND,
        404,
      ),
    ).toBe(AI_STUDIO_TASK_NOT_FOUND_MESSAGE);
  });
});
