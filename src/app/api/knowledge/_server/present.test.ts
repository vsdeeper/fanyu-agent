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

import { createChat } from '@/app/api/chats/_server/store';
import type { EngineEntry } from './client';
import { presentEntry } from './present';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

function engineEntry(chatId: string): EngineEntry {
  return {
    id: 'entry1',
    title: '宋代商业',
    question: '宋代经济怎么样',
    excerpt: '商业繁荣',
    chatId,
    messageId: 'msg1',
    imageCount: 1,
    documentCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    content: '宋代商业很繁荣',
    sources: [{ url: 'https://example.test/song', title: '史料' }],
    assets: [
      {
        id: 'asset1',
        kind: 'image',
        fileName: 'song.png',
        mediaType: 'image/png',
        byteSize: 8,
        description: '市集',
      },
    ],
  };
}

afterAll(() => {
  if (typeof holders.chatDir === 'string') {
    rmSync(holders.chatDir, { recursive: true, force: true });
  }
});

beforeEach(() => {
  sqlite().exec('DELETE FROM messages; DELETE FROM image_assets; DELETE FROM chats;');
});

describe('presentEntry', () => {
  it('补上附件地址，并标明原会话是否还在', async () => {
    const chatId = await createChat();
    const entry = engineEntry(chatId);

    const presented = await presentEntry(entry);

    expect(presented).toEqual({
      ...entry,
      assets: [{ ...entry.assets[0], url: '/api/knowledge/entry1/assets/asset1' }],
      chatExists: true,
    });

    const missing = await presentEntry({ ...entry, chatId: 'missing' });
    expect(missing.chatExists).toBe(false);
    expect(missing.assets[0]?.url).toBe('/api/knowledge/entry1/assets/asset1');
    expect(missing.content).toBe(entry.content);
  });
});
