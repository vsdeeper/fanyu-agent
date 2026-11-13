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

import { DEFAULT_CHAT_TITLE } from './constants';
import { createChat, deleteChat, listChats, loadChat, saveChat } from './store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

const userMessage = {
  id: 'u1',
  role: 'user',
  parts: [{ type: 'text', text: '宋代经济怎么样', state: 'done' }],
} satisfies UIMessage;

const assistantMessage = {
  id: 'a1',
  role: 'assistant',
  parts: [
    { type: 'reasoning', text: '先核对年代', state: 'done' },
    { type: 'text', text: '宋代商业很繁荣', state: 'done' },
    { type: 'source-url', sourceId: 'src-1', url: 'https://example.test/song', title: '史料' },
  ],
} satisfies UIMessage;

function setUpdatedAt(id: string, iso: string): void {
  sqlite().prepare('UPDATE chats SET updated_at = ? WHERE id = ?').run(iso, id);
}

afterAll(() => {
  if (typeof holders.chatDir === 'string') {
    rmSync(holders.chatDir, { recursive: true, force: true });
  }
});

beforeEach(() => {
  sqlite().exec('DELETE FROM messages; DELETE FROM image_assets; DELETE FROM chats;');
});

describe('会话存储', () => {
  it('新建后按更新时间倒序列出，删除后列表和读取都不再有它', async () => {
    const older = await createChat();
    const newer = await createChat();
    setUpdatedAt(older, '2026-01-01T00:00:00.000Z');
    setUpdatedAt(newer, '2026-06-01T00:00:00.000Z');

    const listed = await listChats();
    expect(listed.map((item) => item.id)).toEqual([newer, older]);
    expect(listed.every((item) => item.title === DEFAULT_CHAT_TITLE)).toBe(true);

    const loaded = await loadChat(older);
    expect(loaded.messages).toEqual([]);
    expect(loaded.title).toBe(DEFAULT_CHAT_TITLE);

    await deleteChat(newer);
    expect((await listChats()).map((item) => item.id)).toEqual([older]);
    await expect(loadChat(newer)).rejects.toThrow('会话不存在');
  });

  it('UIMessage JSON 原样往返，reasoning part 落盘后仍在', async () => {
    const id = await createChat();
    await saveChat({ chatId: id, messages: [userMessage, assistantMessage] });

    const loaded = await loadChat(id);
    expect(loaded.messages).toEqual([userMessage, assistantMessage]);
    expect(loaded.title).toBe('宋代经济怎么样');

    const row = sqlite().prepare('SELECT data FROM messages WHERE id = ?').get('a1') as {
      data: string;
    };
    const stored = JSON.parse(row.data) as UIMessage;
    expect(stored).toEqual(assistantMessage);
    expect(stored.parts.some((part) => part.type === 'reasoning')).toBe(true);

    await deleteChat(id);
    const left = sqlite()
      .prepare('SELECT COUNT(*) AS n FROM messages WHERE chat_id = ?')
      .get(id) as {
      n: number;
    };
    expect(left.n).toBe(0);
    await expect(loadChat(id)).rejects.toThrow('会话不存在');
  });
});
