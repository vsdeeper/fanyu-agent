import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const holder = vi.hoisted(() => ({ dir: '' }));

vi.mock('@/lib/server/local-config', () => ({
  readDataDir: () => holder.dir,
}));

import { getChatDir, getDataDir, getDb, isDataDirLocked } from './client';

const GLOBAL_KEYS = [
  '__aiAgentSqlite',
  '__aiAgentDb',
  '__aiAgentDbReady',
  '__aiAgentDataDir',
] as const;

const tempDir = mkdtempSync(path.join(tmpdir(), 'fanyu-db-'));
holder.dir = tempDir;

type SqliteHandle = {
  close: () => void;
  pragma: (source: string, options: { simple: true }) => unknown;
};

let snapshot: Partial<Record<(typeof GLOBAL_KEYS)[number], unknown>> = {};

function globals(): Record<string, unknown> {
  return globalThis as unknown as Record<string, unknown>;
}

beforeAll(() => {
  const g = globals();
  snapshot = {};
  for (const key of GLOBAL_KEYS) snapshot[key] = g[key];
  for (const key of GLOBAL_KEYS) delete g[key];
});

afterAll(() => {
  const g = globals();
  const opened = g.__aiAgentSqlite as SqliteHandle | undefined;
  const prior = snapshot.__aiAgentSqlite as SqliteHandle | undefined;
  if (opened && opened !== prior) opened.close();
  for (const key of GLOBAL_KEYS) {
    if (snapshot[key] === undefined) delete g[key];
    else g[key] = snapshot[key];
  }
  rmSync(tempDir, { recursive: true, force: true });
});

describe('数据目录锁定与迁移', () => {
  it('首次读取锁定临时目录，之后忽略配置变更', () => {
    expect(isDataDirLocked()).toBe(false);
    expect(getDataDir()).toBe(tempDir);
    expect(isDataDirLocked()).toBe(true);
    expect(getChatDir()).toBe(path.join(tempDir, 'chats'));

    holder.dir = path.join(tempDir, 'changed');
    expect(getDataDir()).toBe(tempDir);
  });

  it('在临时目录建库、跑迁移并复用同一连接', () => {
    const db = getDb();
    expect(getDb()).toBe(db);

    const sqlite = globals().__aiAgentSqlite as SqliteHandle;
    expect(sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
    const row = (
      sqlite as unknown as { prepare: (sql: string) => { get: () => { name: string } | undefined } }
    )
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'chats'")
      .get();
    expect(row?.name).toBe('chats');
    expect(path.resolve(String(globals().__aiAgentDataDir))).toBe(path.resolve(tempDir));
  });
});
