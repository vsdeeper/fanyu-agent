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
import { AI_STUDIO_WORKFLOW_MISSING_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import { GRAPH_NAME_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode } from '@/lib/server/api-response';
import { handleCreateStudio, handleListStudios } from './handle-studios';
import { createWorkflow } from '@/app/api/workflow/_server/store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function post(body: unknown): Request {
  return new Request('https://example.test/ai-studio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function postRaw(body: string): Request {
  return new Request('https://example.test/ai-studio', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

beforeEach(() => {
  sqlite().exec(`
    DELETE FROM ai_studio_tasks;
    DELETE FROM ai_studios;
    DELETE FROM workflow_runs;
    DELETE FROM workflows;
  `);
});

describe('工作室列表', () => {
  it('一开始是空列表', async () => {
    const data = await expectOk<{ items: unknown[] }>(handleListStudios());
    expect(data.items).toEqual([]);
  });

  it('名称或工作流无效时返回 400，工作流不存在时返回 404', async () => {
    const broken = await handleCreateStudio(postRaw('not-json'));
    expect(await expectFail(broken, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
    const unnamed = await handleCreateStudio(post({ name: '  ', workflowId: 'wf' }));
    expect(await expectFail(unnamed, ApiErrorCode.INVALID_PARAMS, 400)).toBe(GRAPH_NAME_MESSAGE);
    const noWorkflow = await handleCreateStudio(post({ name: '工作室', workflowId: '  ' }));
    expect(await expectFail(noWorkflow, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请选择工作流');

    const missing = await handleCreateStudio(post({ name: '工作室', workflowId: 'missing' }));
    expect(await expectFail(missing, ApiErrorCode.WORKFLOW_NOT_FOUND, 404)).toBe(
      AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
    );
  });

  it('创建后出现在列表里，并带上工作流名称', async () => {
    const workflow = createWorkflow('被绑定的流程');
    const created = await expectOk<{ id: string; workflowName: string }>(
      await handleCreateStudio(post({ name: '  内容工作室  ', workflowId: `  ${workflow.id}  ` })),
    );
    expect(created).toMatchObject({
      name: '内容工作室',
      workflowId: workflow.id,
      workflowName: '被绑定的流程',
    });

    const listed = await expectOk<{ items: { id: string }[] }>(handleListStudios());
    expect(listed.items.map((item) => item.id)).toEqual([created.id]);
  });
});
