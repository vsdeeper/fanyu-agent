import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AiStudioListItem } from '@/app/api/ai-studio/_shared/types';
import type { WorkflowListItem } from '@/app/api/workflow/_shared/types';
import { apiDelete, apiGet, apiPost } from '@/lib/client/api-client';
import { aiStudioTasksPath } from '../../../_utils/paths';

/** 工作室卡片的加载、新建、删除和进入任务列表。失败提示由 api-client 弹出。 */
export function useAiStudioLanding() {
  const router = useRouter();
  const [items, setItems] = useState<AiStudioListItem[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [studios, flow] = await Promise.all([
      apiGet<{ items: AiStudioListItem[] }>('/api/ai-studio'),
      apiGet<{ items: WorkflowListItem[] }>('/api/workflow'),
    ]);
    setItems(studios.items);
    setWorkflows(flow.items);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiGet<{ items: AiStudioListItem[] }>('/api/ai-studio')
      .then(async (studios) => {
        const flow = await apiGet<{ items: WorkflowListItem[] }>('/api/workflow');
        if (cancelled) return;
        setItems(studios.items);
        setWorkflows(flow.items);
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setWorkflows([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const create = useCallback(
    async (name: string, workflowId: string) => {
      const studio = await apiPost<AiStudioListItem>('/api/ai-studio', { name, workflowId });
      router.push(aiStudioTasksPath(studio.id));
    },
    [router],
  );

  const remove = useCallback(
    async (id: string) => {
      await apiDelete<null>(`/api/ai-studio/${encodeURIComponent(id)}`);
      await reload();
    },
    [reload],
  );

  const open = useCallback(
    (id: string) => {
      router.push(aiStudioTasksPath(id));
    },
    [router],
  );

  return { items, workflows, loading, create, remove, open };
}
