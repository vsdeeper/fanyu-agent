import { mkdirSync, mkdtempSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createRequire } from 'module';
import { afterEach, describe, expect, it } from 'vitest';
import {
  collectAudioIdsFromNodeOutputsJson,
  listOrphanAudioFiles,
  parseWorkflowAudioAssetId,
  pickKeepRunId,
  planRunPurge,
  purgeWorkflowRunAssets,
} from './purge-workflow-run-assets.mjs';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const temps = [];

afterEach(() => {
  while (temps.length > 0) {
    const dir = temps.pop();
    try {
      require('fs').rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
});

describe('parseWorkflowAudioAssetId', () => {
  it('只认本地朗读地址', () => {
    expect(parseWorkflowAudioAssetId('/api/workflow/audio/a1')).toBe('a1');
    expect(parseWorkflowAudioAssetId('/api/voices/audio/a1')).toBeNull();
  });
});

describe('collectAudioIdsFromNodeOutputsJson', () => {
  it('收集并去重', () => {
    const ids = collectAudioIdsFromNodeOutputsJson(
      JSON.stringify({
        read: { url: '/api/workflow/audio/a1' },
        end: { 成片: '/api/workflow/audio/a1' },
      }),
    );
    expect([...ids]).toEqual(['a1']);
  });
});

describe('pickKeepRunId / planRunPurge', () => {
  it('保留最新非 abandoned', () => {
    const rows = [
      {
        id: 'old',
        workflow_id: 'w1',
        status: 'done',
        updated_at: '2020-01-01',
        node_outputs: '{}',
      },
      {
        id: 'new',
        workflow_id: 'w1',
        status: 'done',
        updated_at: '2021-01-01',
        node_outputs: '{}',
      },
      {
        id: 'paused',
        workflow_id: 'w1',
        status: 'abandoned',
        updated_at: '2022-01-01',
        node_outputs: '{}',
      },
    ];
    expect(pickKeepRunId(rows)).toBe('new');
    expect(
      planRunPurge(rows)
        .map((row) => row.id)
        .sort(),
    ).toEqual(['old', 'paused']);
  });

  it('全是 abandoned 时全部删除', () => {
    const rows = [
      {
        id: 'a',
        workflow_id: 'w1',
        status: 'abandoned',
        updated_at: '2021-01-01',
        node_outputs: '{}',
      },
    ];
    expect(pickKeepRunId(rows)).toBeNull();
    expect(planRunPurge(rows).map((row) => row.id)).toEqual(['a']);
  });
});

describe('listOrphanAudioFiles', () => {
  it('跳过仍被引用的文件', () => {
    expect(listOrphanAudioFiles(['keep.wav', 'gone.mp3', 'notes.txt'], new Set(['keep']))).toEqual([
      'gone.mp3',
    ]);
  });
});

describe('purgeWorkflowRunAssets', () => {
  it('只留最新 run，并删未引用音频', () => {
    const root = mkdtempSync(join(tmpdir(), 'fanyu-purge-'));
    temps.push(root);
    const dataDir = join(root, 'data');
    const audioDir = join(dataDir, 'workflow', 'audio');
    mkdirSync(audioDir, { recursive: true });
    const dbPath = join(dataDir, 'app.db');
    const db = new Database(dbPath);
    db.exec(`
      CREATE TABLE workflows (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        graph TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE workflow_runs (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        status TEXT NOT NULL,
        inputs TEXT NOT NULL,
        node_outputs TEXT NOT NULL,
        paused_node_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE ai_studio_tasks (
        id TEXT PRIMARY KEY,
        studio_id TEXT NOT NULL,
        name TEXT NOT NULL,
        status TEXT NOT NULL,
        inputs TEXT NOT NULL,
        node_outputs TEXT NOT NULL,
        paused_node_id TEXT,
        active_node_id TEXT,
        error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    db.prepare(
      'INSERT INTO workflows (id, name, graph, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run('wf', 'wf', '{}', '2020-01-01', '2020-01-01');
    db.prepare(
      `INSERT INTO workflow_runs
        (id, workflow_id, status, inputs, node_outputs, paused_node_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    ).run(
      'old',
      'wf',
      'done',
      '{}',
      JSON.stringify({ read: { url: '/api/workflow/audio/old-audio' } }),
      '2020-01-01',
      '2020-01-01',
    );
    db.prepare(
      `INSERT INTO workflow_runs
        (id, workflow_id, status, inputs, node_outputs, paused_node_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    ).run(
      'keep',
      'wf',
      'done',
      '{}',
      JSON.stringify({ read: { url: '/api/workflow/audio/keep-audio' } }),
      '2021-01-01',
      '2021-01-01',
    );
    db.prepare(
      `INSERT INTO ai_studio_tasks
        (id, studio_id, name, status, inputs, node_outputs, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      'task',
      'studio',
      't',
      'done',
      '{}',
      JSON.stringify({ read: { url: '/api/workflow/audio/studio-audio' } }),
      '2021-01-01',
      '2021-01-01',
    );
    writeFileSync(join(audioDir, 'old-audio.wav'), Buffer.from([1, 2, 3, 4]));
    writeFileSync(join(audioDir, 'keep-audio.wav'), Buffer.from([5, 6]));
    writeFileSync(join(audioDir, 'studio-audio.mp3'), Buffer.from([7]));
    writeFileSync(join(audioDir, 'orphan.wav'), Buffer.from([8, 9, 10]));
    db.close();

    const result = purgeWorkflowRunAssets({ dataDir, dbPath, audioDir });
    expect(result.deletedRuns).toBe(1);
    expect(result.deletedAudioFiles).toBe(2);
    expect(existsSync(join(audioDir, 'old-audio.wav'))).toBe(false);
    expect(existsSync(join(audioDir, 'orphan.wav'))).toBe(false);
    expect(existsSync(join(audioDir, 'keep-audio.wav'))).toBe(true);
    expect(existsSync(join(audioDir, 'studio-audio.mp3'))).toBe(true);
    expect(readdirSync(audioDir).sort()).toEqual(['keep-audio.wav', 'studio-audio.mp3']);

    const check = new Database(dbPath);
    const ids = check
      .prepare('SELECT id FROM workflow_runs')
      .all()
      .map((row) => row.id);
    expect(ids).toEqual(['keep']);
    check.close();
  });
});
