import 'server-only';

import type { SpeechProviderId } from '@/app/api/voices/_shared/types';
import { bailianSpeech } from './bailian/client';
import type { SpeechProvider } from './types';

/** 已接入的声音供应商。新增时在这里登记同级目录的适配器。 */
const REGISTRY: Record<SpeechProviderId, SpeechProvider> = {
  bailian: bailianSpeech,
};

/** 按音色记录上的供应商取适配器。 */
export function getSpeechProvider(id: SpeechProviderId): SpeechProvider {
  return REGISTRY[id];
}
