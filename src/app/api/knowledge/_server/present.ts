import 'server-only';

import { chatExists } from '@/app/api/chats/_server/store';
import type { KnowledgeEntry } from '../_shared/types';
import { buildKnowledgeAssetUrl } from '../_shared/url';
import type { EngineEntry } from './client';

/** 给引擎返回的条目补上附件地址和原会话是否还在。 */
export async function presentEntry(entry: EngineEntry): Promise<KnowledgeEntry> {
  return {
    ...entry,
    assets: entry.assets.map((asset) => ({
      ...asset,
      url: buildKnowledgeAssetUrl(entry.id, asset.id),
    })),
    chatExists: await chatExists(entry.chatId),
  };
}
