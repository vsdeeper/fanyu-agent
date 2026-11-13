import type { UIMessage } from 'ai';

import type { ModelRuntimeSettings } from '@/lib/model/types';
import { parseModelRuntimeSettings } from '@/lib/model/settings';

export type ChatPostBody = {
  id: string;
  message?: UIMessage;
  userLocation?: unknown;
  settings: ModelRuntimeSettings;
};

export async function parseChatPostBody(req: Request): Promise<ChatPostBody | { error: string }> {
  const raw = (await req.json()) as Record<string, unknown>;
  const id = typeof raw.id === 'string' ? raw.id : '';
  const parsed = parseModelRuntimeSettings(raw.settings);
  if (!parsed.ok) {
    return { error: parsed.message };
  }
  return {
    id,
    message: raw.message as UIMessage | undefined,
    userLocation: raw.userLocation,
    settings: parsed.settings,
  };
}
