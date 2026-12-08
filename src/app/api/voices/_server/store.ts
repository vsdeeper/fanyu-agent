import 'server-only';

import { eq } from 'drizzle-orm';
import { getDb } from '@/lib/db/client';
import { speechVoices } from '@/lib/db/schema';
import type { SpeechProviderId } from '@/app/api/voices/_shared/types';

export type SpeechVoiceRow = typeof speechVoices.$inferSelect;

/** 全部音色，新的在前。 */
export function listSpeechVoiceRows(): SpeechVoiceRow[] {
  return getDb()
    .select()
    .from(speechVoices)
    .all()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 按本地 id 取一条。 */
export function getSpeechVoice(id: string): SpeechVoiceRow | null {
  return getDb().select().from(speechVoices).where(eq(speechVoices.id, id)).get() ?? null;
}

/** 按供应商音色 id 取一条。朗读运行用它找到该走哪家供应商。 */
export function getSpeechVoiceByVoiceId(voiceId: string): SpeechVoiceRow | null {
  return getDb().select().from(speechVoices).where(eq(speechVoices.voiceId, voiceId)).get() ?? null;
}

/** 某一供应商下已经占用的名称。 */
export function listSpeechVoiceNames(provider: string): string[] {
  return getDb()
    .select({ name: speechVoices.name })
    .from(speechVoices)
    .where(eq(speechVoices.provider, provider))
    .all()
    .map((row) => row.name);
}

/** 写入一条音色。名称冲突由唯一索引抛出。 */
export function insertSpeechVoice(row: {
  id: string;
  provider: SpeechProviderId;
  modelId: string;
  name: string;
  voiceId: string;
  createdAt: string;
}): void {
  getDb().insert(speechVoices).values(row).run();
}

/** 只改显示名，不碰供应商。 */
export function updateSpeechVoiceName(id: string, name: string): void {
  getDb().update(speechVoices).set({ name }).where(eq(speechVoices.id, id)).run();
}

/** 记下已经生成的试听文件。 */
export function updateSpeechVoicePreview(id: string, previewAssetId: string): void {
  getDb().update(speechVoices).set({ previewAssetId }).where(eq(speechVoices.id, id)).run();
}

/** 删掉本地记录。供应商侧要先删成功。 */
export function deleteSpeechVoiceRow(id: string): void {
  getDb().delete(speechVoices).where(eq(speechVoices.id, id)).run();
}
