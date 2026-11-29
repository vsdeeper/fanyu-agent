import 'server-only';

import { isSpeechProviderId } from '@/app/api/voices/_shared/types';
import { VOICE_MISSING_MESSAGE, SPEECH_UPSTREAM_MESSAGE } from '@/app/api/voices/_shared/constants';
import { saveWorkflowAudio } from '@/app/api/voices/_server/files';
import { getSpeechProvider } from '@/app/api/voices/_server/providers/registry';
import { findSpeechVoiceByProviderId } from '@/app/api/voices/_server/service';
import { workflowAudioUrl } from '@/app/api/workflow/_shared/audio-url';
import { MISSING_CREDENTIAL_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { WorkflowExecutionError, type RunSpeech } from '@/app/api/workflow/_shared/execute';
import { findCredential } from '@/lib/model/settings';
import type { ProviderCredential } from '@/lib/model/types';

/**
 * 按音色记录上的供应商合成一段音频，并立刻存到本地。
 * 不调用复刻。供应商的临时地址不返回给浏览器。
 */
export function createWorkflowSpeechRunner(
  providerConfigs: readonly ProviderCredential[],
): RunSpeech {
  return async (args) => {
    const row = findSpeechVoiceByProviderId(args.voiceId);
    if (!row || !isSpeechProviderId(row.provider)) {
      throw new WorkflowExecutionError(VOICE_MISSING_MESSAGE);
    }
    const credential = findCredential(providerConfigs, row.provider);
    if (!credential) throw new WorkflowExecutionError(MISSING_CREDENTIAL_MESSAGE);
    try {
      const bytes = await getSpeechProvider(row.provider).synthesize({
        credential,
        modelId: row.modelId,
        voiceId: row.voiceId,
        text: args.text,
        rate: args.rate,
        volume: args.volume,
      });
      const assetId = crypto.randomUUID();
      saveWorkflowAudio(assetId, bytes);
      return { url: workflowAudioUrl(assetId), voiceId: row.voiceId };
    } catch (err) {
      if (err instanceof WorkflowExecutionError) throw err;
      console.error('[workflow speech]', err);
      throw new WorkflowExecutionError(SPEECH_UPSTREAM_MESSAGE);
    }
  };
}
