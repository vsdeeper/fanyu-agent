import type BetterSqlite3 from 'better-sqlite3';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server/stop-on-signal', () => ({
  onProcessSignal: vi.fn(),
}));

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

import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { AI_STUDIO_NOT_FOUND_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import { ApiErrorCode } from '@/lib/server/api-response';
import { handleDeleteStudio, handleGetStudio } from './handle-studio';
import { createStudio } from './studios';
import { createWorkflow } from '@/app/api/workflow/_server/store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

beforeEach(() => {
  sqlite().exec(`
    DELETE FROM ai_studio_tasks;
    DELETE FROM ai_studios;
    DELETE FROM workflow_runs;
    DELETE FROM workflows;
  `);
});

describe('工作室详情', () => {
  it('不存在时读取和删除都返回 404', async () => {
    expect(
      await expectFail(handleGetStudio('missing'), ApiErrorCode.AI_STUDIO_NOT_FOUND, 404),
    ).toBe(AI_STUDIO_NOT_FOUND_MESSAGE);
    expect(
      await expectFail(handleDeleteStudio('missing'), ApiErrorCode.AI_STUDIO_NOT_FOUND, 404),
    ).toBe(AI_STUDIO_NOT_FOUND_MESSAGE);
  });

  it('读取工作室，删除后绑定解除', async () => {
    const workflow = createWorkflow('被绑定');
    const studio = createStudio('工作室', workflow.id);
    const loaded = await expectOk<{ id: string; workflowName: string }>(handleGetStudio(studio.id));
    expect(loaded).toMatchObject({ id: studio.id, name: '工作室', workflowName: '被绑定' });

    expect(await expectOk(handleDeleteStudio(studio.id))).toBeNull();
    expect(
      await expectFail(handleGetStudio(studio.id), ApiErrorCode.AI_STUDIO_NOT_FOUND, 404),
    ).toBe(AI_STUDIO_NOT_FOUND_MESSAGE);
  });
});
