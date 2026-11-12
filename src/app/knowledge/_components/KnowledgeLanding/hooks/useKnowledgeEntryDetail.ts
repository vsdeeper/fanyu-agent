import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '@/lib/client/api-client';
import { buildKnowledgeEntryUrl } from '@/app/api/knowledge/_shared/url';
import type { KnowledgeEntry } from '@/app/api/knowledge/_shared/types';

type Loaded = { id: string; entry: KnowledgeEntry | null };

/**
 * 按 id 读取条目全文，查看和编辑抽屉各用一份。version 变化时重新读取，
 * 重新读取期间保留旧内容不闪加载态；replace 用接口返回的新条目直接替换。失败提示由 api-client 弹出。
 */
export function useKnowledgeEntryDetail(entryId: string | null, version = 0) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!entryId) return;
    let cancelled = false;
    void apiGet<KnowledgeEntry>(buildKnowledgeEntryUrl(entryId))
      .then((entry) => {
        if (!cancelled) setLoaded({ id: entryId, entry });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ id: entryId, entry: null });
      });
    return () => {
      cancelled = true;
    };
  }, [entryId, version]);

  const current = entryId && loaded?.id === entryId ? loaded : null;

  const replace = useCallback(
    (entry: KnowledgeEntry) => {
      if (entryId) setLoaded({ id: entryId, entry });
    },
    [entryId],
  );

  return {
    entry: current?.entry ?? null,
    loading: Boolean(entryId) && !current,
    replace,
  };
}
