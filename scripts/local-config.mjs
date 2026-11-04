/**
 * 读取 data/local-config.json。路径与字段须与 src/lib/server/local-config.ts 一致。
 * 供同步 / checkpoint 脚本使用；文件缺失或损坏时返回空对象。
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

export function readLocalConfigFile() {
  const filePath = join(process.cwd(), 'data', 'local-config.json');
  if (!existsSync(filePath)) return {};
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!raw || typeof raw !== 'object') return {};
    return raw;
  } catch {
    return {};
  }
}
