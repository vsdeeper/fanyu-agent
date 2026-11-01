import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WORKFLOW_PATH } from '@/components/AppLayout/constants';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/client/api-client';
import type { WorkflowDetail, WorkflowListItem } from '@/app/api/workflow/_shared/types';

/** 工作流列表的加载、按名称搜索、新建、改名和删除。失败提示由 api-client 弹出。 */
export function useWorkflowList() {
  const router = useRouter();
  const [items, setItems] = useState<WorkflowListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const keywordRef = useRef<string | undefined>(undefined);

  const fetchItems = useCallback(async (name?: string) => {
    const query = new URLSearchParams();
    if (name) query.set('name', name);
    const suffix = query.size > 0 ? `?${query.toString()}` : '';
    const data = await apiGet<{ items: WorkflowListItem[] }>(`/api/workflow${suffix}`);
    return data.items;
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchItems()
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchItems]);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await fetchItems(keywordRef.current));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [fetchItems]);

  const search = useCallback(
    async (name?: string) => {
      keywordRef.current = name;
      setLoading(true);
      try {
        setItems(await fetchItems(name));
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    },
    [fetchItems],
  );

  const open = useCallback(
    (item: WorkflowListItem) => {
      router.push(`${WORKFLOW_PATH}/${item.id}`);
    },
    [router],
  );

  const create = useCallback(
    async (name: string) => {
      const detail = await apiPost<WorkflowDetail>('/api/workflow', { name });
      router.push(`${WORKFLOW_PATH}/${detail.id}`);
    },
    [router],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      await apiPut<WorkflowDetail>(`/api/workflow/${id}`, { name });
      await reload();
    },
    [reload],
  );

  const remove = useCallback(
    async (id: string) => {
      await apiDelete<null>(`/api/workflow/${id}`);
      await reload();
    },
    [reload],
  );

  return { items, loading, reload, search, open, create, rename, remove };
}
