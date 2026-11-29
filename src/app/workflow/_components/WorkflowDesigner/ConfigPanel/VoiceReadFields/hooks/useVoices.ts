import { useCallback, useEffect, useState } from 'react';
import type { SpeechProviderId, SpeechVoice } from '@/app/api/voices/_shared/types';
import { apiGet, apiPatch, apiPost, apiRequest } from '@/lib/client/api-client';
import type { ProviderCredential } from '@/lib/model/types';

type UseVoicesArgs = {
  providerConfigs: readonly ProviderCredential[];
  draftVoiceIds: readonly string[];
};

/**
 * 全局音色库。列表、复刻、改名、删除和试听都走这里。
 * draftVoiceIds 让当前画布上还没保存的选择也显示为使用中。
 */
export function useVoices({ providerConfigs, draftVoiceIds }: UseVoicesArgs) {
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
  const draft = draftVoiceIds.join(',');

  const reload = useCallback(async () => {
    const query = draft ? `?draft=${encodeURIComponent(draft)}` : '';
    const rows = await apiGet<SpeechVoice[]>(`/api/voices${query}`);
    setVoices(rows);
    return rows;
  }, [draft]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const query = draft ? `?draft=${encodeURIComponent(draft)}` : '';
        const rows = await apiGet<SpeechVoice[]>(`/api/voices${query}`);
        if (!cancelled) setVoices(rows);
      } catch {
        // 请求层已经提示
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [draft]);

  const create = useCallback(
    async (provider: SpeechProviderId, modelId: string, audio: string) => {
      const created = await apiPost<SpeechVoice>('/api/voices', {
        provider,
        modelId,
        audio,
        providerConfigs,
      });
      await reload();
      return created;
    },
    [providerConfigs, reload],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      const updated = await apiPatch<SpeechVoice>(`/api/voices/${id}`, {
        name,
        draftVoiceIds,
      });
      setVoices((current) => current.map((voice) => (voice.id === id ? updated : voice)));
      return updated;
    },
    [draftVoiceIds],
  );

  const remove = useCallback(
    async (id: string) => {
      await apiRequest<{ id: string }>(`/api/voices/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerConfigs, draftVoiceIds }),
      });
      setVoices((current) => current.filter((voice) => voice.id !== id));
    },
    [draftVoiceIds, providerConfigs],
  );

  const preview = useCallback(
    async (id: string) => {
      const updated = await apiPost<SpeechVoice>(`/api/voices/${id}/preview`, { providerConfigs });
      setVoices((current) => current.map((voice) => (voice.id === id ? updated : voice)));
      return updated;
    },
    [providerConfigs],
  );

  return { voices, reload, create, rename, remove, preview };
}
