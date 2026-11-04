import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';

/**
 * 本机目录：数据目录、这台电脑的云盘数据目录。只读 `data/local-config.json`。
 * 高德 Key 不在这里，由浏览器随逆地理请求带上。
 * 不加 `server-only`：drizzle-kit 会导入。勿从 Client Component 引用。
 */
export type LocalConfig = {
  /** 相对项目的数据目录，里面是 chats、studio、app.db。换电脑仍用相对路径。 */
  dataDir: string;
  /** 云盘数据目录。推到云盘的 local-config.json 使用同一个路径。 */
  remoteDataDir: string;
};

/** 与 scripts/local-config.mjs 的相对路径保持一致。 */
export function localConfigPath(root = process.cwd()): string {
  return path.join(root, 'data', 'local-config.json');
}

function pickString(record: Record<string, unknown>, key: keyof LocalConfig): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

function readFileConfig(root: string): Partial<LocalConfig> | null {
  const filePath = localConfigPath(root);
  if (!existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
    if (!raw || typeof raw !== 'object') return null;
    const record = raw as Record<string, unknown>;
    return {
      dataDir: pickString(record, 'dataDir'),
      remoteDataDir: pickString(record, 'remoteDataDir'),
    };
  } catch {
    return null;
  }
}

/** 当前本机目录。没有配置文件时两项都是空字符串。 */
export function readLocalConfig(root = process.cwd()): LocalConfig {
  const file = readFileConfig(root);
  return {
    dataDir: file?.dataDir ?? '',
    remoteDataDir: file?.remoteDataDir ?? '',
  };
}

/** 写入本机目录。调用方须先校验非空。 */
export function writeLocalConfig(config: LocalConfig, root = process.cwd()): void {
  const filePath = localConfigPath(root);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
}

/** 数据目录。未在应用配置里填写时抛错。 */
export function readDataDir(root = process.cwd()): string {
  const dir = readLocalConfig(root).dataDir.trim();
  if (!dir) {
    throw new Error('请先在应用配置中填写数据目录');
  }
  return dir;
}

/**
 * 当前进程已经用过数据目录时，新目录要等重启才生效。
 * 未锁定则下次读取会直接用新值。
 */
export function dataDirNeedsRestart(lockedDir: string | undefined, nextDir: string): boolean {
  if (!lockedDir?.trim()) return false;
  return path.resolve(lockedDir) !== path.resolve(nextDir);
}
