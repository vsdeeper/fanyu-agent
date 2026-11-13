import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from '@/lib/db/schema';

type AppDb = BetterSQLite3Database<typeof schema>;

export type MemoryDb = {
  sqlite: Database.Database;
  db: AppDb;
  /** 与生产 getDb 同形，便于 mock @/lib/db/client。 */
  getDb: () => AppDb;
};

/**
 * 用 drizzle/ 目录的真实迁移建 :memory: 库。
 * 表结构跟着迁移走，避免测试里手写 CREATE TABLE 和线上不一致。
 */
export function createMemoryDb(): MemoryDb {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  return { sqlite, db, getDb: () => db };
}
