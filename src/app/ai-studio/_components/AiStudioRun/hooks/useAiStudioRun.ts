import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AiStudioTaskDetail } from '@/app/api/ai-studio/_shared/types';
import { hasApproximatePlace } from '@/app/api/geo/_shared/place';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import { reachableNeedsLocation } from '@/app/api/workflow/_shared/run-config';
import { apiGet, apiPatch, apiPost } from '@/lib/client/api-client';
import { getUserLocation } from '@/lib/client/user-location';
import { useChatSettingsStore } from '@/stores/chat-settings';
import { aiStudioTasksPath } from '../../../_utils/paths';

type ResumeBody = { nodeId: string; text: string; optionId?: string };

async function readLocation(detail: AiStudioTaskDetail): Promise<UserLocation | undefined> {
  if (!reachableNeedsLocation(detail.graph.nodes, detail.graph.edges)) return undefined;
  const location = await getUserLocation();
  return hasApproximatePlace(location) ? location : undefined;
}

/** 使用页的任务详情、输入草稿和开始 / 停止 / 继续。离开页面不取消运行。 */
export function useAiStudioRun(studioId: string, taskId: string) {
  const router = useRouter();
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const [detail, setDetail] = useState<AiStudioTaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [acting, setActing] = useState(false);
  const statusRef = useRef<AiStudioTaskDetail['status'] | null>(null);
  const draftTimer = useRef<number | null>(null);
  const taskUrl = `/api/ai-studio/${encodeURIComponent(studioId)}/tasks/${encodeURIComponent(taskId)}`;

  const load = useCallback(
    async (silent: boolean) => {
      const next = await apiGet<AiStudioTaskDetail>(taskUrl, silent ? { silent: true } : undefined);
      statusRef.current = next.status;
      setDetail(next);
      setMissing(false);
      return next;
    },
    [taskUrl],
  );

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    let cancelled = false;
    void apiGet<AiStudioTaskDetail>(taskUrl, { silent: true })
      .then((next) => {
        if (cancelled) return;
        statusRef.current = next.status;
        setDetail(next);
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
  }, [taskUrl]);

  useEffect(() => {
    if (detail?.status !== 'running') return;
    let cancelled = false;
    let timer = 0;
    const tick = async () => {
      try {
        const next = await apiGet<AiStudioTaskDetail>(taskUrl, { silent: true });
        if (cancelled) return;
        statusRef.current = next.status;
        setDetail(next);
        if (next.status === 'running') timer = window.setTimeout(() => void tick(), 1000);
      } catch {
        if (!cancelled) timer = window.setTimeout(() => void tick(), 1000);
      }
    };
    timer = window.setTimeout(() => void tick(), 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [detail?.status, taskUrl]);

  useEffect(
    () => () => {
      if (draftTimer.current) window.clearTimeout(draftTimer.current);
    },
    [],
  );

  const saveInputs = useCallback(
    (inputs: Record<string, string>) => {
      if (draftTimer.current) window.clearTimeout(draftTimer.current);
      draftTimer.current = window.setTimeout(() => {
        if (statusRef.current === 'running') return;
        void apiPatch(taskUrl, { inputs }, { silent: true }).catch(() => undefined);
      }, 400);
    },
    [taskUrl],
  );

  const start = useCallback(
    async (inputs: Record<string, string>) => {
      if (!detail) return;
      setActing(true);
      try {
        const userLocation = await readLocation(detail);
        await apiPost(`${taskUrl}/run`, { inputs, providerConfigs, userLocation });
        await load(true);
      } finally {
        setActing(false);
      }
    },
    [detail, load, providerConfigs, taskUrl],
  );

  const stop = useCallback(async () => {
    setActing(true);
    try {
      await apiPost(`${taskUrl}/stop`);
      await load(true);
    } finally {
      setActing(false);
    }
  }, [load, taskUrl]);

  const resume = useCallback(
    async (confirm: ResumeBody) => {
      if (!detail) return;
      setActing(true);
      try {
        const userLocation = await readLocation(detail);
        await apiPost(`${taskUrl}/resume`, { confirm, providerConfigs, userLocation });
        await load(true);
      } finally {
        setActing(false);
      }
    },
    [detail, load, providerConfigs, taskUrl],
  );

  const back = useCallback(() => {
    router.push(aiStudioTasksPath(studioId));
  }, [router, studioId]);

  return { detail, loading, missing, acting, saveInputs, start, stop, resume, back };
}
