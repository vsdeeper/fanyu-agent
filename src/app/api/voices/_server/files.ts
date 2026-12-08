import 'server-only';

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import path from 'path';
import type { SpeechAudioFormat } from '@/app/api/voices/_shared/types';
import { getDataDir } from '@/lib/db/client';

const ASSET_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** 试听新合成写 wav。朗读按所选格式写 wav 或 mp3。读的时候两种都认，wav 优先。 */
const AUDIO_FILES = [
  { extension: '.wav', contentType: 'audio/wav' },
  { extension: '.mp3', contentType: 'audio/mpeg' },
] as const;

const WRITE_AUDIO = AUDIO_FILES[0];

export type StoredAudio = {
  bytes: Uint8Array;
  contentType: string;
};

function ensureDir(parts: string[]): string {
  const dir = path.join(getDataDir(), ...parts);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

function fileIn(dir: string, assetId: string, extension: string): string | null {
  if (!ASSET_ID.test(assetId)) return null;
  const root = path.resolve(dir);
  const file = path.resolve(root, `${assetId}${extension}`);
  if (!file.startsWith(`${root}${path.sep}`)) return null;
  return file;
}

function readStored(dir: string, assetId: string): StoredAudio | null {
  for (const item of AUDIO_FILES) {
    const file = fileIn(dir, assetId, item.extension);
    if (!file || !existsSync(file)) continue;
    return { bytes: new Uint8Array(readFileSync(file)), contentType: item.contentType };
  }
  return null;
}

function removeStored(dir: string, assetId: string): void {
  for (const item of AUDIO_FILES) {
    const file = fileIn(dir, assetId, item.extension);
    if (!file || !existsSync(file)) continue;
    rmSync(file);
  }
}

/** 音色试听。全局一份，不跟某条工作流走。 */
export function saveVoicePreview(assetId: string, bytes: Uint8Array): void {
  const file = fileIn(ensureDir(['voices']), assetId, WRITE_AUDIO.extension);
  if (!file) throw new Error('无效的试听文件');
  writeFileSync(file, bytes);
}

/** 读试听文件。不存在时返回 null。 */
export function readVoicePreview(assetId: string): StoredAudio | null {
  return readStored(ensureDir(['voices']), assetId);
}

/** 删掉试听文件。文件已经不在时也算成功。 */
export function removeVoicePreview(assetId: string): void {
  removeStored(ensureDir(['voices']), assetId);
}

function audioSpec(format: SpeechAudioFormat): (typeof AUDIO_FILES)[number] {
  const extension = format === 'mp3' ? '.mp3' : '.wav';
  const found = AUDIO_FILES.find((item) => item.extension === extension);
  if (!found) throw new Error('无效的音频格式');
  return found;
}

/**
 * 一次朗读的音频。这是运行产物，不是音色库。
 * 同一 id 下另一种扩展名删掉，读文件时先找 wav，旧文件会盖住新的 mp3。
 */
export function saveWorkflowAudio(
  assetId: string,
  bytes: Uint8Array,
  format: SpeechAudioFormat = 'wav',
): void {
  const dir = ensureDir(['workflow', 'audio']);
  const chosen = audioSpec(format);
  const file = fileIn(dir, assetId, chosen.extension);
  if (!file) throw new Error('无效的音频文件');
  for (const item of AUDIO_FILES) {
    if (item.extension === chosen.extension) continue;
    const other = fileIn(dir, assetId, item.extension);
    if (!other || !existsSync(other)) continue;
    rmSync(other);
  }
  writeFileSync(file, bytes);
}

/** 按生成的 id 读朗读结果。 */
export function readWorkflowAudio(assetId: string): StoredAudio | null {
  return readStored(ensureDir(['workflow', 'audio']), assetId);
}

/** 删掉一次朗读产物。文件已经不在时也算成功。 */
export function removeWorkflowAudio(assetId: string): void {
  removeStored(ensureDir(['workflow', 'audio']), assetId);
}

/** 批量删朗读产物。非法 id 跳过。 */
export function removeWorkflowAudioAssets(assetIds: readonly string[]): void {
  for (const assetId of assetIds) {
    if (!ASSET_ID.test(assetId)) continue;
    removeWorkflowAudio(assetId);
  }
}

/** 音频 id 是否只含安全字符。 */
export function isAudioAssetId(assetId: string): boolean {
  return ASSET_ID.test(assetId);
}
