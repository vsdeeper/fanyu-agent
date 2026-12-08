import { useCallback, useEffect, useState } from 'react';
import type { SpeechProviderId, SpeechVoice } from '@/app/api/voices/_shared/types';
import { apiGet, apiPatch, apiPost, apiRequest } from '@/lib/client/api-client';
import type { ProviderCredential } from '@/lib/model/types';

type UseVoicesArgs = {
  providerConfigs: readonly ProviderCredential[];
  draftVoiceIds: readonly string[];
  /** 当前正在编辑的工作流。草稿里的音色算进它的名称。 */
  workflowId: string;
  /** 工作流保存成功后递增。草稿 id 不变时也要重算引用了哪些工作流。 */
  usageRevision?: number;
};

/** 列表要同时带上未保存的选择和当前工作流，工作流列才能对上画布。 */
function voiceListQuery(draft: string, workflowId: string): string {
  const params = new URLSearchParams();
  if (draft) params.set('draft', draft);
  if (workflowId) params.set('workflow', workflowId);
  const query = params.toString();
  return query ? `?${query}` : '';
}

/**
 * 全局音色库。列表、复刻、改名、删除和试听都走这里。
 * draftVoiceIds 让当前画布上还没保存的选择也出现在工作流列。
 */
export function useVoices({
  providerConfigs,
  draftVoiceIds,
  workflowId,
  usageRevision = 0,
}: UseVoicesArgs) {
  const [voices, setVoices] = useState<SpeechVoice[]>([]);
  const draft = draftVoiceIds.join(',');

  const reload = useCallback(async () => {
    const rows = await apiGet<SpeechVoice[]>(`/api/voices${voiceListQuery(draft, workflowId)}`);
    setVoices(rows);
    return rows;
  }, [draft, workflowId]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const rows = await apiGet<SpeechVoice[]>(`/api/voices${voiceListQuery(draft, workflowId)}`);
        if (!cancelled) setVoices(rows);
      } catch {
        // 请求层已经提示
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [draft, usageRevision, workflowId]);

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

  const rename = useCallback(async (id: string, name: string) => {
    const updated = await apiPatch<SpeechVoice>(`/api/voices/${id}`, { name });
    setVoices((current) => current.map((voice) => (voice.id === id ? updated : voice)));
    return updated;
  }, []);

  const remove = useCallback(
    async (id: string) => {
      await apiRequest<{ id: string }>(`/api/voices/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerConfigs }),
      });
      setVoices((current) => current.filter((voice) => voice.id !== id));
    },
    [providerConfigs],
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
