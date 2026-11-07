import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AiStudioTaskList, AiStudioTaskListItem } from '@/app/api/ai-studio/_shared/types';
import { AI_STUDIO_PATH } from '@/components/AppLayout/constants';
import { apiDelete, apiGet, apiPost } from '@/lib/client/api-client';
import { aiStudioTaskPath } from '../../../_utils/paths';

/** 任务列表的加载、新建、删除和进入使用页。失败提示由 api-client 弹出。 */
export function useAiStudioTaskList(studioId: string) {
  const router = useRouter();
  const [studioName, setStudioName] = useState('');
  const [items, setItems] = useState<AiStudioTaskListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<AiStudioTaskList>(
        `/api/ai-studio/${encodeURIComponent(studioId)}/tasks`,
      );
      setStudioName(data.studio.name);
      setItems(data.items);
      setMissing(false);
    } catch {
      /* api-client 已提示 */
    } finally {
      setLoading(false);
    }
  }, [studioId]);

  useEffect(() => {
    let cancelled = false;
    void apiGet<AiStudioTaskList>(`/api/ai-studio/${encodeURIComponent(studioId)}/tasks`, {
      silent: true,
    })
      .then((data) => {
        if (cancelled) return;
        setStudioName(data.studio.name);
        setItems(data.items);
        setMissing(false);
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studioId]);

  const create = useCallback(
    async (name: string) => {
      const task = await apiPost<AiStudioTaskListItem>(
        `/api/ai-studio/${encodeURIComponent(studioId)}/tasks`,
        { name },
      );
      router.push(aiStudioTaskPath(studioId, task.id));
    },
    [router, studioId],
  );

  const remove = useCallback(
    async (taskId: string) => {
      await apiDelete<null>(
        `/api/ai-studio/${encodeURIComponent(studioId)}/tasks/${encodeURIComponent(taskId)}`,
      );
      await reload();
    },
    [reload, studioId],
  );

  const open = useCallback(
    (taskId: string) => {
      router.push(aiStudioTaskPath(studioId, taskId));
    },
    [router, studioId],
  );

  const back = useCallback(() => {
    router.push(AI_STUDIO_PATH);
  }, [router]);

  return { studioName, items, loading, missing, reload, create, remove, open, back };
}
