import { rmSync } from 'node:fs';
import type BetterSqlite3 from 'better-sqlite3';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const holders = vi.hoisted(() => ({
  sqlite: null as unknown,
  db: null as unknown,
  chatDir: null as string | null,
}));

vi.mock('@/lib/db/client', async () => {
  const { createMemoryDb } = await import('../../../../../test/helpers/memory-db');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  if (!holders.sqlite) {
    const memory = createMemoryDb();
    holders.sqlite = memory.sqlite;
    holders.db = memory.db;
    holders.chatDir = mkdtempSync(join(tmpdir(), 'fanyu-chats-'));
  }
  return {
    getDb: () => holders.db,
    getChatDir: () => holders.chatDir,
  };
});

import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { handleBatchDeleteChats } from './handle-batch-delete';
import { createChat, loadChat } from './store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function deleteRequest(body: unknown): Request {
  return new Request('http://local.test/api/chats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

afterAll(() => {
  if (typeof holders.chatDir === 'string') {
    rmSync(holders.chatDir, { recursive: true, force: true });
  }
});

beforeEach(() => {
  sqlite().exec('DELETE FROM messages; DELETE FROM image_assets; DELETE FROM chats;');
});

describe('handleBatchDeleteChats', () => {
  it('没有可删的 id 时返回参数无效', async () => {
    const res = await handleBatchDeleteChats(deleteRequest({ ids: [] }));
    expect(await expectFail(res, 40001, 400)).toBe('请选择要删除的对话');
  });

  it('删除指定会话并返回条数，未选中的仍在', async () => {
    const first = await createChat();
    const second = await createChat();
    const kept = await createChat();

    const data = await expectOk<{ deleted: number }>(
      await handleBatchDeleteChats(deleteRequest({ ids: [first, second, first] })),
    );

    expect(data.deleted).toBe(2);
    await expect(loadChat(first)).rejects.toThrow('会话不存在');
    await expect(loadChat(second)).rejects.toThrow('会话不存在');
    await expect(loadChat(kept)).resolves.toMatchObject({ id: kept });
  });
});
