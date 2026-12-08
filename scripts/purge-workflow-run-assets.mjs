#!/usr/bin/env node
/**
 * 清理工作流运行脏数据（一次性维护）：
 * 1. 每个工作流只留最新一条非 abandoned 的 workflow_runs；其余行删除并顺带删其朗读文件
 * 2. 再扫 data/workflow/audio，删掉未被剩余 runs / ai_studio_tasks 引用的文件
 *
 * 请先关闭 Next / 知识库引擎，建议先 pnpm db:checkpoint。
 * 可重复执行，幂等。
 */
import { createRequire } from 'module';
import { existsSync, readdirSync, rmSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { pathToFileURL } from 'url';
import { readLocalConfigFile } from './local-config.mjs';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const WORKFLOW_AUDIO_URL = /^\/api\/workflow\/audio\/([A-Za-z0-9_-]+)$/;
const AUDIO_FILE = /^([A-Za-z0-9_-]{1,80})\.(wav|mp3)$/i;

/** 解析本地数据目录，只读 data/local-config.json */
export function getLocalDataDir(root = process.cwd()) {
  const raw = readLocalConfigFile(root).dataDir?.trim();
  if (!raw) {
    throw new Error('未配置数据目录，请在应用配置中填写');
  }
  return resolve(root, raw);
}

/** 从朗读 URL 取出 asset id。 */
export function parseWorkflowAudioAssetId(value) {
  if (typeof value !== 'string') return null;
  const match = WORKFLOW_AUDIO_URL.exec(value);
  return match?.[1] ?? null;
}

/** 从 node_outputs JSON 字符串收集朗读 id。 */
export function collectAudioIdsFromNodeOutputsJson(raw) {
  const ids = new Set();
  let json;
  try {
    json = JSON.parse(raw);
  } catch {
    return ids;
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) return ids;
  for (const fields of Object.values(json)) {
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
    for (const value of Object.values(fields)) {
      const id = parseWorkflowAudioAssetId(value);
      if (id) ids.add(id);
    }
  }
  return ids;
}

/**
 * 每个工作流保留哪一条 run。
 * 与 getLatestWorkflowRun 一致：updated_at 最新且 status != abandoned；
 * 若全是 abandoned，返回 null（该工作流 runs 全删）。
 */
export function pickKeepRunId(rows) {
  const ranked = [...rows].sort((a, b) => {
    if (a.updated_at === b.updated_at) return b.id.localeCompare(a.id);
    return a.updated_at < b.updated_at ? 1 : -1;
  });
  for (const row of ranked) {
    if (row.status !== 'abandoned') return row.id;
  }
  return null;
}

/** 按 workflow_id 分组后，算出应删除的 run id 与其 node_outputs。 */
export function planRunPurge(rows) {
  const byWorkflow = new Map();
  for (const row of rows) {
    const list = byWorkflow.get(row.workflow_id) ?? [];
    list.push(row);
    byWorkflow.set(row.workflow_id, list);
  }
  const deleteRows = [];
  for (const list of byWorkflow.values()) {
    const keepId = pickKeepRunId(list);
    for (const row of list) {
      if (row.id === keepId) continue;
      deleteRows.push(row);
    }
  }
  return deleteRows;
}

/** 目录里哪些音频文件的 asset id 不在引用集合中。 */
export function listOrphanAudioFiles(fileNames, referencedIds) {
  const orphans = [];
  for (const name of fileNames) {
    const match = AUDIO_FILE.exec(name);
    if (!match) continue;
    const assetId = match[1];
    if (referencedIds.has(assetId)) continue;
    orphans.push(name);
  }
  return orphans;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/**
 * 执行清理。opts 可注入 dataDir / db 便于测试。
 * @returns {{ deletedRuns: number, deletedAudioFiles: number, freedBytes: number }}
 */
export function purgeWorkflowRunAssets(opts = {}) {
  const dataDir = opts.dataDir ?? getLocalDataDir();
  const dbPath = opts.dbPath ?? join(dataDir, 'app.db');
  const audioDir = opts.audioDir ?? join(dataDir, 'workflow', 'audio');
  const closeDb = !opts.db;
  const db = opts.db ?? new Database(dbPath);

  let deletedRuns = 0;
  let deletedAudioFiles = 0;
  let freedBytes = 0;

  try {
    const runRows = db
      .prepare('SELECT id, workflow_id, status, node_outputs, updated_at FROM workflow_runs')
      .all();
    const toDelete = planRunPurge(runRows);
    const deleteStmt = db.prepare('DELETE FROM workflow_runs WHERE id = ?');
    const removeAudio = (assetIds) => {
      if (!existsSync(audioDir)) return;
      for (const assetId of assetIds) {
        for (const ext of ['.wav', '.mp3']) {
          const file = join(audioDir, `${assetId}${ext}`);
          if (!existsSync(file)) continue;
          freedBytes += statSync(file).size;
          rmSync(file);
          deletedAudioFiles += 1;
        }
      }
    };

    for (const row of toDelete) {
      removeAudio(collectAudioIdsFromNodeOutputsJson(row.node_outputs));
      deleteStmt.run(row.id);
      deletedRuns += 1;
    }

    const referenced = new Set();
    const remainingRuns = db.prepare('SELECT node_outputs FROM workflow_runs').all();
    for (const row of remainingRuns) {
      for (const id of collectAudioIdsFromNodeOutputsJson(row.node_outputs)) {
        referenced.add(id);
      }
    }
    let taskRows = [];
    try {
      taskRows = db.prepare('SELECT node_outputs FROM ai_studio_tasks').all();
    } catch {
      taskRows = [];
    }
    for (const row of taskRows) {
      for (const id of collectAudioIdsFromNodeOutputsJson(row.node_outputs)) {
        referenced.add(id);
      }
    }

    if (existsSync(audioDir)) {
      const names = readdirSync(audioDir);
      for (const name of listOrphanAudioFiles(names, referenced)) {
        const file = join(audioDir, name);
        if (!existsSync(file)) continue;
        freedBytes += statSync(file).size;
        rmSync(file);
        deletedAudioFiles += 1;
      }
    }
  } finally {
    if (closeDb) db.close();
  }

  return { deletedRuns, deletedAudioFiles, freedBytes };
}

function main() {
  try {
    const dataDir = getLocalDataDir();
    const dbPath = join(dataDir, 'app.db');
    if (!existsSync(dbPath)) {
      console.error(`应用库不存在: ${dbPath}`);
      process.exit(1);
    }
    const result = purgeWorkflowRunAssets({ dataDir, dbPath });
    console.log(
      `清理完成：删除运行 ${result.deletedRuns} 条，删除音频 ${result.deletedAudioFiles} 个，约释放 ${formatSize(result.freedBytes)}。`,
    );
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  return import.meta.url === pathToFileURL(entry).href;
}

if (isMainModule()) {
  main();
}
