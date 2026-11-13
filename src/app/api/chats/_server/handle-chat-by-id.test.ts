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
import type { ChatRecord } from '../_shared/types';
import { handleDeleteChat, handleGetChat } from './handle-chat-by-id';
import { createChat, saveChat } from './store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

const assistantMessage = {
  id: 'a1',
  role: 'assistant',
  parts: [
    { type: 'reasoning', text: '先核对年代', state: 'done' },
    { type: 'text', text: '宋代商业很繁荣', state: 'done' },
  ],
} satisfies UIMessage;

afterAll(() => {
  if (typeof holders.chatDir === 'string') {
    rmSync(holders.chatDir, { recursive: true, force: true });
  }
});

beforeEach(() => {
  sqlite().exec('DELETE FROM messages; DELETE FROM image_assets; DELETE FROM chats;');
});

describe('handleGetChat', () => {
  it('会话不存在时返回 40401', async () => {
    const res = await handleGetChat('missing-chat');
    expect(await expectFail(res, 40401, 404)).toBe('会话不存在');
  });

  it('读取时带回完整消息，含 reasoning part', async () => {
    const id = await createChat();
    await saveChat({ chatId: id, messages: [assistantMessage] });

    const data = await expectOk<ChatRecord>(await handleGetChat(id));

    expect(data.id).toBe(id);
    expect(data.messages).toEqual([assistantMessage]);
  });
});

describe('handleDeleteChat', () => {
  it('删除后再次读取返回 40401', async () => {
    const id = await createChat();

    expect(await expectOk(await handleDeleteChat(id))).toBeNull();
    await expectFail(await handleGetChat(id), 40401, 404);
  });
});
