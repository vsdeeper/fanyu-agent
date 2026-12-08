import 'server-only';

import { isSpeechProviderId } from '@/app/api/voices/_shared/types';
import {
  VOICE_MISSING_MESSAGE,
  SPEECH_RATE_LIMIT_MESSAGE,
  SPEECH_UPSTREAM_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import { compileSpeechMarkup } from '@/app/api/voices/_shared/speech-markup';
import {
  semitonesToSpeechPitch,
  speechStyleInstruction,
} from '@/app/api/voices/_shared/speech-settings';
import { boostWavBass } from '@/app/api/voices/_server/bass-boost';
import { saveWorkflowAudio } from '@/app/api/voices/_server/files';
import { getSpeechProvider } from '@/app/api/voices/_server/providers/registry';
import { findSpeechVoiceByProviderId } from '@/app/api/voices/_server/service';
import { workflowAudioUrl } from '@/app/api/workflow/_shared/audio-url';
import { MISSING_CREDENTIAL_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { WorkflowExecutionError, type RunSpeech } from '@/app/api/workflow/_shared/execute';
import { findCredential } from '@/lib/model/settings';
import type { ProviderCredential } from '@/lib/model/types';

/**
 * 按节点上的供应商合成一段音频，并立刻存到本地。
 * 复刻音色按供应商 voice id 取记录。
 * 合成前才把停顿标记编成百炼 SSML，其它节点看不到这层转换。
 */
export function createWorkflowSpeechRunner(
  providerConfigs: readonly ProviderCredential[],
): RunSpeech {
  return async (args) => {
    if (!isSpeechProviderId(args.provider)) {
      throw new WorkflowExecutionError(VOICE_MISSING_MESSAGE);
    }
    const row = findSpeechVoiceByProviderId(args.voiceId);
    if (!row || !isSpeechProviderId(row.provider)) {
      throw new WorkflowExecutionError(VOICE_MISSING_MESSAGE);
    }
    const provider = row.provider;
    const modelId = row.modelId;
    const voiceId = args.voiceId.trim();
    const credential = findCredential(providerConfigs, provider);
    if (!credential) throw new WorkflowExecutionError(MISSING_CREDENTIAL_MESSAGE);
    const compiled = compileSpeechMarkup(args.text);

    try {
      let bytes = await getSpeechProvider(provider).synthesize({
        credential,
        modelId,
        voiceId,
        text: compiled.text,
        rate: args.rate,
        volume: args.volume,
        pitch: semitonesToSpeechPitch(args.pitch),
        instruction: speechStyleInstruction(args.style),
        enableSsml: compiled.enableSsml,
        format: args.format,
        sampleRate: args.sampleRate,
      });
      if (args.bassBoost && args.format === 'wav') bytes = boostWavBass(bytes);
      const assetId = crypto.randomUUID();
      saveWorkflowAudio(assetId, bytes, args.format);
      return { url: workflowAudioUrl(assetId), voiceId };
    } catch (err) {
      if (err instanceof WorkflowExecutionError) throw err;
      if (err instanceof Error && err.message === SPEECH_RATE_LIMIT_MESSAGE) {
        throw new WorkflowExecutionError(SPEECH_RATE_LIMIT_MESSAGE);
      }
      console.error('[workflow speech]', err);
      throw new WorkflowExecutionError(SPEECH_UPSTREAM_MESSAGE);
    }
  };
}
