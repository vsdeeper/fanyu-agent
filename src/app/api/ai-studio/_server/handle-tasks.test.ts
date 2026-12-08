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
import { AI_STUDIO_NOT_FOUND_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import {
  GRAPH_NAME_MESSAGE,
  GRAPH_NAME_TOO_LONG_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode } from '@/lib/server/api-response';
import { handleCreateTask, handleListTasks } from './handle-tasks';
import { createStudio } from './studios';
import { createWorkflow } from '@/app/api/workflow/_server/store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function post(body: unknown): Request {
  return new Request('https://example.test/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function postRaw(body: string): Request {
  return new Request('https://example.test/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

function seedStudio() {
  const workflow = createWorkflow('列表流');
  const studio = createStudio('工作室', workflow.id);
  return { workflow, studio };
}

beforeEach(() => {
  sqlite().exec(`
    DELETE FROM ai_studio_tasks;
    DELETE FROM ai_studios;
    DELETE FROM workflow_runs;
    DELETE FROM workflows;
  `);
});

describe('任务列表', () => {
  it('工作室不存在时返回 404', async () => {
    const res = handleListTasks('missing');
    expect(await expectFail(res, ApiErrorCode.AI_STUDIO_NOT_FOUND, 404)).toBe(
      AI_STUDIO_NOT_FOUND_MESSAGE,
    );
  });

  it('返回工作室摘要，并按更新时间倒序列出任务', async () => {
    const { studio, workflow } = seedStudio();
    const empty = await expectOk<{ studio: { workflowName: string }; items: unknown[] }>(
      handleListTasks(studio.id),
    );
    expect(empty.studio).toMatchObject({
      id: studio.id,
      name: '工作室',
      workflowId: workflow.id,
      workflowName: workflow.name,
    });
    expect(empty.items).toEqual([]);

    const first = await expectOk<{ id: string }>(
      await handleCreateTask(studio.id, post({ name: '甲' })),
    );
    const second = await expectOk<{ id: string }>(
      await handleCreateTask(studio.id, post({ name: '乙' })),
    );
    sqlite()
      .prepare('UPDATE ai_studio_tasks SET updated_at = ? WHERE id = ?')
      .run('2020-01-01T00:00:00.000Z', first.id);
    const listed = await expectOk<{ items: { id: string; name: string; status: string }[] }>(
      handleListTasks(studio.id),
    );
    expect(listed.items.map((item) => item.id)).toEqual([second.id, first.id]);
    expect(listed.items[0]).toMatchObject({ name: '乙', status: 'idle' });
  });
});

describe('新建任务', () => {
  it('名称无效或请求体不是对象时返回 400', async () => {
    const { studio } = seedStudio();
    const broken = await handleCreateTask(studio.id, postRaw('not-json'));
    expect(await expectFail(broken, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
    const empty = await handleCreateTask(studio.id, post({ name: '  ' }));
    expect(await expectFail(empty, ApiErrorCode.INVALID_PARAMS, 400)).toBe(GRAPH_NAME_MESSAGE);
    const tooLong = await handleCreateTask(studio.id, post({ name: '名'.repeat(41) }));
    expect(await expectFail(tooLong, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      GRAPH_NAME_TOO_LONG_MESSAGE,
    );
  });

  it('工作室不存在时返回 404', async () => {
    const res = await handleCreateTask('missing', post({ name: '甲' }));
    expect(await expectFail(res, ApiErrorCode.AI_STUDIO_NOT_FOUND, 404)).toBe(
      AI_STUDIO_NOT_FOUND_MESSAGE,
    );
  });

  it('只收下任务名并建成空闲任务', async () => {
    const { studio } = seedStudio();
    const created = await expectOk<{ id: string; name: string; status: string }>(
      await handleCreateTask(studio.id, post({ name: '  第一篇  ' })),
    );
    expect(created).toMatchObject({ name: '第一篇', status: 'idle' });
    expect(created.id).toEqual(expect.any(String));
  });
});
