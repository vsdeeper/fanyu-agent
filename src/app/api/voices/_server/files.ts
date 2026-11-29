import 'server-only';

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import path from 'path';
import { getDataDir } from '@/lib/db/client';

const ASSET_ID = /^[A-Za-z0-9_-]{1,80}$/;

function ensureDir(parts: string[]): string {
  const dir = path.join(getDataDir(), ...parts);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

function fileIn(dir: string, assetId: string): string | null {
  if (!ASSET_ID.test(assetId)) return null;
  const root = path.resolve(dir);
  const file = path.resolve(root, `${assetId}.mp3`);
  if (!file.startsWith(`${root}${path.sep}`)) return null;
  return file;
}

/** 音色试听。全局一份，不跟某条工作流走。 */
export function saveVoicePreview(assetId: string, bytes: Uint8Array): void {
  const file = fileIn(ensureDir(['voices']), assetId);
  if (!file) throw new Error('无效的试听文件');
  writeFileSync(file, bytes);
}

/** 读试听文件。不存在时返回 null。 */
export function readVoicePreview(assetId: string): Uint8Array | null {
  const file = fileIn(ensureDir(['voices']), assetId);
  if (!file || !existsSync(file)) return null;
  return readFileSync(file);
}

/** 删掉试听文件。文件已经不在时也算成功。 */
export function removeVoicePreview(assetId: string): void {
  const file = fileIn(ensureDir(['voices']), assetId);
  if (!file || !existsSync(file)) return;
  rmSync(file);
}

/** 一次朗读的 mp3。这是运行产物，不是音色库。 */
export function saveWorkflowAudio(assetId: string, bytes: Uint8Array): void {
  const file = fileIn(ensureDir(['workflow', 'audio']), assetId);
  if (!file) throw new Error('无效的音频文件');
  writeFileSync(file, bytes);
}

/** 按生成的 id 读朗读结果。 */
export function readWorkflowAudio(assetId: string): Uint8Array | null {
  const file = fileIn(ensureDir(['workflow', 'audio']), assetId);
  if (!file || !existsSync(file)) return null;
  return readFileSync(file);
}

/** 音频 id 是否只含安全字符。 */
export function isAudioAssetId(assetId: string): boolean {
  return ASSET_ID.test(assetId);
}
