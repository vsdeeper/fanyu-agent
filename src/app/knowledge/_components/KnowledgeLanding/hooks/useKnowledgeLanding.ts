import { useCallback, useEffect, useState } from 'react';
import { App } from 'antd';
import { ApiClientError, apiDelete, apiGet, apiPost } from '@/lib/client/api-client';
import { buildKnowledgeEntryUrl } from '@/app/api/knowledge/_shared/url';
import {
  KNOWLEDGE_API_PATH,
  KNOWLEDGE_PAGE_SIZE,
  KNOWLEDGE_SEARCH_TOP_K,
  KNOWLEDGE_UNAVAILABLE_CODE,
} from '@/app/api/knowledge/_shared/constants';
import type {
  KnowledgeEntryList,
  KnowledgeEntrySummary,
  KnowledgeSearchHit,
} from '@/app/api/knowledge/_shared/types';
/**
 * 知识库页的数据：无检索词时分页列表，有检索词时显示检索结果。
 * 引擎没启动时 unavailable 为 true，页面改显示启动提示，不弹错误。
 */
export function useKnowledgeLanding() {
  const { message } = App.useApp();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<KnowledgeEntrySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [hits, setHits] = useState<KnowledgeSearchHit[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [version, setVersion] = useState(0);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiClientError && err.code === KNOWLEDGE_UNAVAILABLE_CODE) {
        setUnavailable(true);
        return;
      }
      message.error(err instanceof ApiClientError ? err.message : '请求失败，请稍后重试');
    },
    [message],
  );

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        if (query) {
          const result = await apiPost<{ hits: KnowledgeSearchHit[] }>(
            `${KNOWLEDGE_API_PATH}/search`,
            { query, topK: KNOWLEDGE_SEARCH_TOP_K },
            { silent: true },
          );
          if (!cancelled) setHits(result.hits);
        } else {
          const params = new URLSearchParams({
            page: String(page),
            pageSize: String(KNOWLEDGE_PAGE_SIZE),
          });
          const result = await apiGet<KnowledgeEntryList>(`${KNOWLEDGE_API_PATH}?${params}`, {
            silent: true,
          });
          if (!cancelled) {
            setItems(result.items);
            setTotal(result.total);
          }
        }
        if (!cancelled) setUnavailable(false);
      } catch (err) {
        if (!cancelled) handleError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [query, page, version, handleError]);

  /** 提交检索词；空字符串回到列表。重复提交同一个词也会重新检索 */
  const search = useCallback((value: string) => {
    setQuery(value.trim());
    setVersion((current) => current + 1);
  }, []);

  /** 编辑或删除后回到第 1 页重新拉取；列表按更新时间倒序，刚改的条目在第 1 页 */
  const reload = useCallback(() => {
    setPage(1);
    setVersion((current) => current + 1);
  }, []);

  /** 删除条目后刷新当前视图；失败提示由 api-client 弹出，这里不再抛出 */
  const remove = useCallback(
    async (id: string) => {
      try {
        await apiDelete<null>(buildKnowledgeEntryUrl(id));
      } catch {
        return;
      }
      message.success('已删除');
      reload();
    },
    [message, reload],
  );

  return {
    query,
    page,
    pageSize: KNOWLEDGE_PAGE_SIZE,
    items,
    total,
    hits,
    loading,
    unavailable,
    search,
    setPage,
    reload,
    remove,
  };
}
