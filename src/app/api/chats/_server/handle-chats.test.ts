import { rmSync } from 'node:fs';
import type BetterSqlite3 from 'better-sqlite3';
import type { UIMessage } from 'ai';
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
import { handleCreateChat, handleListChats } from './handle-chats';
import { createChat, saveChat } from './store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function userMessage(id: string, text: string): UIMessage {
  return { id, role: 'user', parts: [{ type: 'text', text, state: 'done' }] };
}

function setCreatedAt(id: string, iso: string): void {
  sqlite().prepare('UPDATE chats SET created_at = ? WHERE id = ?').run(iso, id);
}

afterAll(() => {
  if (typeof holders.chatDir === 'string') {
    rmSync(holders.chatDir, { recursive: true, force: true });
  }
});

beforeEach(() => {
  sqlite().exec('DELETE FROM messages; DELETE FROM image_assets; DELETE FROM chats;');
});

describe('handleListChats', () => {
  it('按标题筛选并走成功信封', async () => {
    const tea = await createChat();
    const breakfast = await createChat();
    await saveChat({ chatId: tea, messages: [userMessage('u-tea', '杭州茶馆')] });
    await saveChat({ chatId: breakfast, messages: [userMessage('u-breakfast', '上海早餐')] });

    const res = await handleListChats(new Request('http://local.test/api/chats?title=茶馆'));
    const data = await expectOk<{ items: { id: string; title: string }[] }>(res);

    expect(data.items).toEqual([expect.objectContaining({ id: tea, title: '杭州茶馆' })]);
  });

  it('按创建时间筛选', async () => {
    const early = await createChat();
    const late = await createChat();
    setCreatedAt(early, '2026-01-01T00:00:00.000Z');
    setCreatedAt(late, '2026-08-01T00:00:00.000Z');

    const res = await handleListChats(
      new Request(
        'http://local.test/api/chats?createdFrom=2026-06-01T00:00:00.000Z&createdTo=2026-12-31T00:00:00.000Z',
      ),
    );
    const data = await expectOk<{ items: { id: string }[] }>(res);

    expect(data.items.map((item) => item.id)).toEqual([late]);
  });

  it('日期不合法时返回参数无效', async () => {
    const res = await handleListChats(new Request('http://local.test/api/chats?createdFrom=昨天'));
    expect(await expectFail(res, 40001, 400)).toBe('查询参数无效');
  });
});

describe('handleCreateChat', () => {
  it('新建会话并返回 id', async () => {
    const data = await expectOk<{ id: string }>(await handleCreateChat());
    const listed = await expectOk<{ items: { id: string; title: string }[] }>(
      await handleListChats(new Request('http://local.test/api/chats')),
    );

    expect(data.id).toBeTruthy();
    expect(listed.items).toEqual([expect.objectContaining({ id: data.id, title: '新对话' })]);
  });
});
