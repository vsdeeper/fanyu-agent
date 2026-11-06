#!/usr/bin/env node
/**
 * 手动镜像同步数据目录（本地 data ↔ 云盘 data）。
 * 目录里有 chats、studio、应用库快照、local-config.json。
 * push：本地 → 云盘。应用库写成新的 app-YYYYMMDD-HHmm.db，不覆盖已有文件。
 * pull：云盘上最新一份快照 → 本地 app.db。没有快照时仍用云盘上的 app.db。
 * local-config.json 里的云盘路径与本机配置一致；pull 把云盘上的云盘路径写回本机。
 * --yes：跳过 pull 确认与风险中止（风险清单仍会打印）
 */
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'fs';
import { dirname, join, resolve } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { createInterface } from 'readline';
import { pathToFileURL } from 'url';
import {
  localConfigFilePath,
  mergePulledLocalConfig,
  readLocalConfigFile,
  toPortableLocalConfig,
  toProjectRelative,
} from './local-config.mjs';

/** 解析本地数据目录，只读 data/local-config.json */
function getLocalDataDir() {
  const raw = readLocalConfigFile().dataDir?.trim();
  if (!raw) {
    console.error('未配置数据目录，请在应用配置中填写');
    process.exit(1);
  }
  return resolve(process.cwd(), raw);
}

/** 解析这台电脑的云盘数据目录，只读 data/local-config.json */
function getRemoteDataDir() {
  const raw = readLocalConfigFile().remoteDataDir?.trim();
  if (!raw) {
    console.error('未配置云盘备份目录，请在应用配置中填写');
    process.exit(1);
  }
  return resolve(raw);
}

/** 应用库：数据目录下的 app.db */
function appDbPath(dataDir) {
  return join(dataDir, 'app.db');
}

/** 快照文件名。分钟名 app-YYYYMMDD-HHmm.db；同一分钟再推则带秒。 */
const SNAPSHOT_NAME = /^app-(\d{8})-(\d{4})(\d{2})?(?:-(\d+))?\.db$/;

/**
 * 把时间格式化成快照文件名。用本地时区，与资源管理器里看到的时间一致。
 * withSeconds 为真时带秒，用来避开同一分钟里已经存在的文件。
 */
export function snapshotFileName(date, withSeconds = false) {
  const pad = (value) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const hm = `${pad(date.getHours())}${pad(date.getMinutes())}`;
  const stamp = withSeconds ? `${hm}${pad(date.getSeconds())}` : hm;
  return `app-${day}-${stamp}.db`;
}

/**
 * 快照文件名的排序键。不匹配的名字（app.db、app(1).db）返回 null。
 * 缺省的秒和序号补零，使 app-20261106-2000.db 早于带秒或带序号的同分钟文件。
 */
export function snapshotSortKey(name) {
  const match = SNAPSHOT_NAME.exec(name);
  if (!match) return null;
  const seconds = match[3] ?? '00';
  const serial = (match[4] ?? '0').padStart(4, '0');
  return `${match[1]}${match[2]}${seconds}${serial}`;
}

/** 在文件名列表里选最新一份快照。没有则返回 null。 */
export function pickSnapshotName(names) {
  let best = null;
  let bestKey = '';
  for (const name of names) {
    const key = snapshotSortKey(name);
    if (key === null || key <= bestKey) continue;
    best = name;
    bestKey = key;
  }
  return best;
}

/**
 * 为这次推送分配一个还不存在的文件名。
 * 先用分钟精度；占用了再用秒；秒也占用或与分钟名排序键相同（整秒为 0）时加序号。
 * exists 接收文件名，返回该名字是否已占用。
 */
export function allocateSnapshotName(date, exists) {
  const minuteName = snapshotFileName(date, false);
  if (!exists(minuteName)) return minuteName;
  const secondName = snapshotFileName(date, true);
  const secondKey = snapshotSortKey(secondName);
  const minuteKey = snapshotSortKey(minuteName);
  if (!exists(secondName) && secondKey > minuteKey) return secondName;
  const base = secondName.slice(0, -'.db'.length);
  for (let serial = 2; serial < 100; serial += 1) {
    const name = `${base}-${serial}.db`;
    if (!exists(name)) return name;
  }
  throw new Error('同一秒内的快照文件名已用尽');
}

/**
 * 云盘上要拉取的库。有快照时用最新一份，忽略 app(1).db 这类冲突副本。
 * 还没有任何快照时，沿用以前推上去的 app.db。
 */
function remoteDbPath(remoteData) {
  if (!existsSync(remoteData)) return null;
  const snapshot = pickSnapshotName(readdirSync(remoteData));
  if (snapshot) return join(remoteData, snapshot);
  const legacy = appDbPath(remoteData);
  return existsSync(legacy) ? legacy : null;
}

/** 会话图片和文档目录 */
function chatsDir(dataDir) {
  return join(dataDir, 'chats');
}

/** 工作室资产目录 */
function studioDir(dataDir) {
  return join(dataDir, 'studio');
}

/** 这个库文件是否带着 WAL 副档。应用在跑时副档还在，此时换库会丢未合并的写入。 */
function hasWalFile(dbPath) {
  return existsSync(`${dbPath}-wal`) || existsSync(`${dbPath}-shm`);
}

/** 应用库摘要（路径、修改时间、大小），供 pull 覆盖前核对两侧差异 */
function describeDbFile(dbPath) {
  if (!dbPath || !existsSync(dbPath)) return `${dbPath ?? '应用库'}（不存在）`;
  const stat = statSync(dbPath);
  return `${dbPath}（${stat.mtime.toLocaleString()}，${(stat.size / 1024 / 1024).toFixed(1)}MB）`;
}

/**
 * 源文件若是云盘脱机占位（attrib 带 O），CopyFile 不会把内容召回。
 * 华为云盘这时返回 Win32 203，Node 报 UNKNOWN / -4094，而且要等近一分钟才失败。
 */
function assertSourceHydrated(from) {
  if (process.platform !== 'win32' || !isOfflinePlaceholder(from)) return;
  console.error(`源文件还在云盘脱机占位，内容不在本机: ${from}`);
  console.error('请在华为云盘中对该文件选择下载，或设为「始终保留在此设备」。');
  console.error('资源管理器里这个文件的大小不再带括号后，再重新同步。');
  process.exit(1);
}

/** attrib 属性区里的 O 表示 Offline。路径可能是本地代码页，只看盘符前的属性字母。 */
function isOfflinePlaceholder(filePath) {
  const attrib = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'attrib.exe');
  const result = spawnSync(attrib, [filePath], { encoding: 'utf8', windowsHide: true });
  if (result.error || result.status !== 0) return false;
  const line = result.stdout.split(/\r?\n/).find((item) => /[A-Za-z]:\\/.test(item));
  if (!line) return false;
  const attrs = line.slice(0, line.search(/[A-Za-z]:\\/));
  return attrs.includes('O');
}

/** 删掉目标。云盘客户端有时把 unlink 报成 errno 0，文件其实已经没了。 */
function removeReplacing(to) {
  if (!existsSync(to)) return;
  try {
    rmSync(to, { force: true });
  } catch (err) {
    const removed = err && (err.errno === 0 || err.code === '');
    if (!removed && existsSync(to)) throw err;
  }
  if (existsSync(to)) {
    throw new Error(`无法替换被占用的文件: ${to}`);
  }
}

function copyFileSyncOrExplain(from, to) {
  try {
    copyFileSync(from, to);
  } catch (err) {
    if (err && err.code === 'UNKNOWN' && err.syscall === 'copyfile') {
      const wrapped = new Error(
        `复制失败（云盘返回了 Node 不识别的错误 ${err.errno}）: ${from} → ${to}`,
      );
      wrapped.cause = err;
      throw wrapped;
    }
    throw err;
  }
}

/**
 * 先写到同目录临时文件，成功后再换上目标。
 * 只用于本地目标：复制失败时原来的文件还在。云盘目标不能这么做。
 */
function copyViaStaging(from, to) {
  const staging = `${to}.${process.pid}.partial`;
  const backup = `${to}.${process.pid}.bak`;
  removeReplacing(staging);
  try {
    copyFileSyncOrExplain(from, staging);
    if (existsSync(to)) renameSync(to, backup);
    try {
      renameSync(staging, to);
    } catch (err) {
      if (!existsSync(to) && existsSync(backup)) renameSync(backup, to);
      throw err;
    }
    if (existsSync(backup)) rmSync(backup, { force: true });
  } catch (err) {
    if (existsSync(staging)) rmSync(staging, { force: true });
    throw err;
  }
}

/**
 * 把单个文件替换到目标路径。
 * 云盘盘符上不能先写旁路文件再改名：客户端会跟上 `*.syncing`，文件一消失就报「文件不存在」。
 * 也不能 cpSync / 对已有文件 copyFileSync：前者 unlink 被当成 errno 0 失败，后者在客户端占用时 EBUSY。
 * 写到云盘时先删掉目标，再把源复制到这个空路径。拉回本地时用 stage，避免复制失败把本地库删掉。
 */
function copyFileReplacing(from, to, { stage = false } = {}) {
  assertSourceHydrated(from);
  if (stage) {
    copyViaStaging(from, to);
    return;
  }
  removeReplacing(to);
  copyFileSyncOrExplain(from, to);
}

/**
 * 把一份库复制到目标路径，连同存在的 WAL 副档。
 * stage 为真时先写临时文件再替换，用于 pull 到本地盘。
 * 源没有副档而目标有时删掉目标副档，避免旧 WAL 套到新库上。
 */
function copyDbFile(srcDb, destDb, { stage }) {
  if (!srcDb || !existsSync(srcDb)) {
    console.error(`源应用库不存在: ${srcDb ?? '云盘上没有快照或 app.db'}`);
    process.exit(1);
  }
  mkdirSync(dirname(destDb), { recursive: true });
  console.log(`复制应用库: ${srcDb} → ${destDb}`);
  for (const suffix of ['', '-wal', '-shm']) {
    const from = `${srcDb}${suffix}`;
    const to = `${destDb}${suffix}`;
    if (existsSync(from)) {
      copyFileReplacing(from, to, { stage });
    } else if (suffix !== '' && existsSync(to)) {
      rmSync(to, { force: true });
    }
  }
}

/**
 * 把本地 app.db 写成云盘上的新快照。不删除、不覆盖已有的 app.db 或旧快照，
 * 避免云盘客户端把替换看成冲突并另存 app(1).db。
 */
function pushDbSnapshot(localData, remoteData) {
  const srcDb = appDbPath(localData);
  if (!existsSync(srcDb)) {
    console.error(`源应用库不存在: ${srcDb}`);
    process.exit(1);
  }
  mkdirSync(remoteData, { recursive: true });
  const name = allocateSnapshotName(new Date(), (fileName) =>
    existsSync(join(remoteData, fileName)),
  );
  const destDb = join(remoteData, name);
  console.log(`推送应用库快照: ${srcDb} → ${destDb}`);
  const written = [];
  try {
    for (const suffix of ['', '-wal', '-shm']) {
      const from = `${srcDb}${suffix}`;
      if (!existsSync(from)) continue;
      const to = `${destDb}${suffix}`;
      copyFileSyncOrExplain(from, to);
      written.push(to);
    }
  } catch (err) {
    for (const file of written) rmSync(file, { force: true });
    throw err;
  }
}

/**
 * 收集本次同步的风险：DB 是会话与资产的引用方，库正在写入或资产目录缺失时同步，
 * 只会得到「有记录、无文件」的资产 404，且要到之后访问任务时才暴露。
 */
function collectSyncRisks({ direction, localData, remoteData }) {
  const risks = [];
  const localDb = appDbPath(localData);
  if (hasWalFile(localDb)) {
    risks.push(`本地应用库存在 -wal/-shm（应用可能正在运行）: ${localDb}`);
  }
  if (direction === 'pull') {
    const remoteDb = remoteDbPath(remoteData);
    if (remoteDb && hasWalFile(remoteDb)) {
      risks.push(`云盘应用库存在 -wal/-shm（上次未关闭应用就同步）: ${remoteDb}`);
    }
    if (!existsSync(studioDir(remoteData))) {
      risks.push(
        `云盘缺少工作室资产目录 ${studioDir(remoteData)}：pull 会把本地 DB 换成远端版本，资产文件不会跟着回来，之后任务资产会 404`,
      );
    }
  }
  if (direction === 'push' && !existsSync(studioDir(localData))) {
    risks.push(
      `本地缺少工作室资产目录 ${studioDir(localData)}：只备份 DB 会让对端出现「有记录、无文件」的资产 404`,
    );
  }
  return risks;
}

/** pull 前交互确认（--yes 跳过） */
function confirmPull(localData) {
  if (process.argv.includes('--yes')) return Promise.resolve(true);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolveConfirm) => {
    rl.question(`pull 将覆盖本地 ${localData}，是否继续？(y/N) `, (answer) => {
      rl.close();
      resolveConfirm(/^y(es)?$/i.test(answer.trim()));
    });
  });
}

/**
 * Windows 下用 robocopy /MIR 镜像同步。
 * 直接启动 System32 里的 exe：shell 会把参数拼进 cmd 且不转义，触发 DEP0190。
 */
function mirrorWithRobocopy(src, dest, extraArgs) {
  mkdirSync(dest, { recursive: true });
  const robocopy = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'robocopy.exe');
  const result = spawnSync(
    robocopy,
    [src, dest, '/MIR', ...extraArgs, '/NFL', '/NDL', '/NJH', '/NJS', '/NC', '/NS', '/NP'],
    { stdio: 'inherit' },
  );
  // robocopy 退出码 0–7 均表示成功；status 为空表示进程没启动
  if (result.error || result.status === null || result.status >= 8) {
    console.error(result.error ?? `robocopy 失败，退出码 ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

/** 非 Windows 平台：递归复制 + 删除目标多余项。skip 中的文件名留在原地。 */
function copyRecursive(from, to, skip) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const fromPath = join(from, entry.name);
    const toPath = join(to, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(fromPath, toPath, skip);
    } else {
      cpSync(fromPath, toPath, { force: true });
    }
  }
}

function removeExtra(from, to, skip) {
  if (!existsSync(to)) return;
  for (const entry of readdirSync(to, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const fromPath = join(from, entry.name);
    const toPath = join(to, entry.name);
    if (!existsSync(fromPath)) {
      rmSync(toPath, { recursive: true, force: true });
    } else if (entry.isDirectory()) {
      removeExtra(fromPath, toPath, skip);
    }
  }
}

function mirrorWithFs(src, dest, skip) {
  mkdirSync(dest, { recursive: true });
  copyRecursive(src, dest, skip);
  removeExtra(src, dest, skip);
}

/**
 * 镜像一个子目录。源不存在时按 required 决定失败或跳过。
 * 配置和数据库不在这里，避免云盘客户端占用。
 */
function mirrorDir(src, dest, { required, label }) {
  if (!existsSync(src)) {
    if (required) {
      console.error(`源目录不存在: ${src}`);
      process.exit(1);
    }
    console.log(`跳过 ${label}：源目录不存在 ${src}`);
    return;
  }
  console.log(`镜像同步 ${label}: ${src} → ${dest}`);
  if (process.platform === 'win32') {
    mirrorWithRobocopy(src, dest, []);
  } else {
    mirrorWithFs(src, dest, new Set());
  }
}

/** 同步 chats 与 studio。应用库和本机配置另外复制。 */
function mirrorAssetDirs(srcData, destData) {
  mirrorDir(chatsDir(srcData), chatsDir(destData), { required: true, label: 'chats' });
  mirrorDir(studioDir(srcData), studioDir(destData), { required: false, label: 'studio' });
}

function readJson(file) {
  if (!existsSync(file)) return {};
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    if (!raw || typeof raw !== 'object') return {};
    return raw;
  } catch {
    return {};
  }
}

function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

/** 把本机配置放到云盘。云盘路径与 data/local-config.json 里的 remoteDataDir 相同。 */
function pushPortableConfig(remoteData) {
  const local = readLocalConfigFile();
  const dataDir = typeof local.dataDir === 'string' ? local.dataDir.trim() : '';
  if (dataDir && !toProjectRelative(dataDir)) {
    console.warn(`数据目录在项目外，相对路径用不上: ${dataDir}`);
  }
  const staging = join(tmpdir(), `fanyu-local-config-${process.pid}.json`);
  writeJson(staging, toPortableLocalConfig(local));
  const src = localConfigFilePath();
  const dest = join(remoteData, 'local-config.json');
  console.log(`复制本机配置: ${src} → ${dest}`);
  try {
    copyFileReplacing(staging, dest);
  } finally {
    rmSync(staging, { force: true });
  }
}

/**
 * 拉配置时采用云盘上的云盘路径，与推上去的配置一致。
 * localBefore 要在镜像之前读好：镜像可能碰到数据目录里的 local-config.json。
 */
function pullMergedConfig(remoteData, localBefore) {
  const remoteFile = join(remoteData, 'local-config.json');
  if (!existsSync(remoteFile)) {
    console.log(`跳过本机配置：云盘没有 ${remoteFile}`);
    return;
  }
  const merged = mergePulledLocalConfig(localBefore, readJson(remoteFile));
  writeJson(localConfigFilePath(), merged);
  console.log(`合并本机配置，云盘路径: ${merged.remoteDataDir || '（未填写）'}`);
}

async function main() {
  const args = process.argv.slice(2).filter((a) => a !== '--yes');
  const direction = args[0];

  if (!direction || !['push', 'pull'].includes(direction)) {
    console.error('用法: node scripts/sync-data.mjs <push|pull> [--yes]');
    console.error('  push  本地数据目录 → 这台电脑的云盘 data');
    console.error('  pull  云盘 data → 本地数据目录');
    console.error('  --yes 跳过确认与风险中止（检测到 WAL 或资产目录缺失时会默认中止）');
    process.exit(1);
  }

  const localData = getLocalDataDir();
  const remoteData = getRemoteDataDir();
  const risks = collectSyncRisks({ direction, localData, remoteData });
  if (risks.length > 0) {
    console.warn('⚠ 检测到同步风险：');
    for (const risk of risks) console.warn(`  - ${risk}`);
    if (!process.argv.includes('--yes')) {
      console.error('已中止，未改动任何数据。建议先关闭应用、确认资产目录齐备后重跑。');
      process.exit(1);
    }
    console.warn('已指定 --yes，按上述风险继续同步。');
  }

  if (direction === 'push') {
    mirrorAssetDirs(localData, remoteData);
    pushDbSnapshot(localData, remoteData);
    pushPortableConfig(remoteData);
    console.log('同步完成。');
    return;
  }

  const remoteDb = remoteDbPath(remoteData);
  const localDb = appDbPath(localData);
  if (!remoteDb) {
    console.error(`云盘上没有应用库快照或 app.db: ${remoteData}`);
    process.exit(1);
  }
  console.log(`即将从云盘拉取并覆盖本地: ${remoteData} → ${localData}`);
  console.log(`  云盘侧: ${describeDbFile(remoteDb)}`);
  console.log(`  本地侧: ${describeDbFile(localDb)}`);
  const ok = await confirmPull(localData);
  if (!ok) {
    console.log('已取消。');
    process.exit(0);
  }
  const localBefore = readJson(localConfigFilePath());
  mirrorAssetDirs(remoteData, localData);
  copyDbFile(remoteDb, localDb, { stage: true });
  pullMergedConfig(remoteData, localBefore);
  console.log('同步完成。');
}

/** 被测试导入时不要跑同步。 */
function isCliEntry() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isCliEntry()) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
