import 'server-only';

import { existsSync, mkdirSync } from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readDataDir } from '@/lib/server/local-config';
import { resolveAppDbPath } from './paths';
import * as schema from './schema';

type Db = BetterSQLite3Database<typeof schema>;

type GlobalDb = {
  __aiAgentSqlite?: Database.Database;
  __aiAgentDb?: Db;
  __aiAgentDbReady?: boolean;
  /** 本进程第一次解析到的数据目录；之后忽略配置文件变更，避免库和图片分家 */
  __aiAgentDataDir?: string;
};

function getGlobal(): GlobalDb {
  return globalThis as unknown as GlobalDb;
}

/**
 * 数据目录。当前进程第一次读到后锁定，改配置要重启才换目录。
 */
export function getDataDir(): string {
  const g = getGlobal();
  if (g.__aiAgentDataDir) return g.__aiAgentDataDir;
  const dir = readDataDir();
  g.__aiAgentDataDir = dir;
  return dir;
}

/** 会话图片和文档所在目录：数据目录下的 chats。 */
export function getChatDir(): string {
  return path.join(getDataDir(), 'chats');
}

/** 当前进程是否已经锁定数据目录。 */
export function isDataDirLocked(): boolean {
  return Boolean(getGlobal().__aiAgentDataDir);
}

function ensureChatDir(chatDir: string): void {
  if (!existsSync(chatDir)) {
    mkdirSync(chatDir, { recursive: true });
  }
}

function createDb(): Db {
  const dataDir = path.resolve(getDataDir());
  ensureChatDir(path.join(dataDir, 'chats'));

  const dbPath = resolveAppDbPath(dataDir);
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath);
  // 修复：WAL 提升并发读；云盘会同步 -wal/-shm，换机前请先关应用以便 checkpoint
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });

  const g = getGlobal();
  g.__aiAgentSqlite = sqlite;
  g.__aiAgentDb = db;
  g.__aiAgentDbReady = true;
  return db;
}

/** 懒初始化：首次调用时建连并 migrate */
export function getDb(): Db {
  const g = getGlobal();
  if (g.__aiAgentDb && g.__aiAgentDbReady) {
    return g.__aiAgentDb;
  }
  return createDb();
}
