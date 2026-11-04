/**
 * 读取 data/local-config.json。字段名须与 src/lib/server/local-config.ts 的 LocalConfig 一致。
 * 供同步 / checkpoint 脚本使用；文件缺失或损坏时返回空对象。
 */
import { existsSync, readFileSync } from 'fs';
import { isAbsolute, join, relative, resolve, sep } from 'path';

export function localConfigFilePath(root = process.cwd()) {
  return join(root, 'data', 'local-config.json');
}

/** 读取本机配置。文件缺失或损坏时返回空对象。 */
export function readLocalConfigFile(root = process.cwd()) {
  const filePath = localConfigFilePath(root);
  if (!existsSync(filePath)) return {};
  try {
    const raw = JSON.parse(readFileSync(filePath, 'utf8'));
    if (!raw || typeof raw !== 'object') return {};
    return raw;
  } catch {
    return {};
  }
}

function pickString(record, key) {
  const value = record?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * 把数据目录收成相对项目的路径。
 * 换电脑后项目可以放在别的盘符，绝对路径会指到这台机器上不存在的位置。
 * 项目外的路径返回空字符串。
 */
export function toProjectRelative(dir) {
  const trimmed = typeof dir === 'string' ? dir.trim() : '';
  if (!trimmed) return '';
  const abs = resolve(process.cwd(), trimmed);
  const rel = relative(process.cwd(), abs);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return '';
  return `./${rel.split(sep).join('/')}`;
}

/**
 * 推到云盘的配置。数据目录收成相对路径，云盘路径与本机配置相同。
 */
export function toPortableLocalConfig(config) {
  const dataDir = pickString(config, 'dataDir');
  return {
    dataDir: toProjectRelative(dataDir) || dataDir,
    remoteDataDir: pickString(config, 'remoteDataDir'),
  };
}

/**
 * 拉取时合并配置。
 * 云盘上的云盘路径优先，这样拉下来和推上去的配置一致。云盘没写时保留本机值。
 * 数据目录本机没填时，用云盘上的相对路径。
 */
export function mergePulledLocalConfig(local, incoming) {
  const localData = pickString(local, 'dataDir');
  const incomingData = pickString(incoming, 'dataDir');
  const localRemote = pickString(local, 'remoteDataDir');
  const incomingRemote = pickString(incoming, 'remoteDataDir');
  return {
    dataDir: localData || incomingData,
    remoteDataDir: incomingRemote || localRemote,
  };
}
