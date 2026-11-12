import { useCallback } from 'react';
import { apiDelete } from '@/lib/client/api-client';
import { buildKnowledgeEntryUrl } from '@/app/api/knowledge/_shared/url';
import { useKnowledgeEntryDetail } from '../../hooks/useKnowledgeEntryDetail';

/** 查看抽屉的数据：按 id 读取（version 变化时重读），删除。失败提示由 api-client 弹出。 */
export function useKnowledgeEntry(entryId: string | null, version: number) {
  const { entry, loading } = useKnowledgeEntryDetail(entryId, version);

  const remove = useCallback(async () => {
    if (!entryId) return;
    await apiDelete<null>(buildKnowledgeEntryUrl(entryId));
  }, [entryId]);

  return { entry, loading, remove };
}
