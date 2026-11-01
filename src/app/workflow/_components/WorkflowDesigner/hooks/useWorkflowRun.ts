import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProviderCredential } from '@/app/api/chat/_shared/chat-settings';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import { RUN_STOPPED } from '../constants';
import type { RunEntry } from '../RunPanel/RunPanel';
import { consumeSseBuffer } from '../sse';

type RunState = {
  running: boolean;
  entries: RunEntry[];
  error: string | null;
};

const INITIAL: RunState = { running: false, entries: [], error: null };

/**
 * 请求运行接口并消费 SSE。
 * 用户停止或离开页面时中止请求。
 */
export function useWorkflowRun() {
  const [state, setState] = useState<RunState>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const run = useCallback(
    async (
      workflowId: string,
      inputs: Record<string, string>,
      providerConfigs: ProviderCredential[],
      userLocation?: UserLocation,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setState({ running: true, entries: [], error: null });

      try {
        const response = await fetch(`/api/workflow/${encodeURIComponent(workflowId)}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            inputs,
            providerConfigs,
            ...(userLocation ? { userLocation } : {}),
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          let message = '运行失败，请稍后重试';
          try {
            const body = (await response.json()) as { message?: string };
            if (body.message) message = body.message;
          } catch {
            /* 保持兜底文案 */
          }
          setState((current) => ({ ...current, running: false, error: message }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          const consumed = consumeSseBuffer(buffer);
          buffer = consumed.rest;
          for (const message of consumed.messages) {
            const payload = JSON.parse(message.data) as {
              nodeId?: string;
              delta?: string;
              outputs?: Record<string, string>;
              message?: string;
            };
            if (message.event === 'node-start' && payload.nodeId) {
              const nodeId = payload.nodeId;
              setState((current) => ({
                ...current,
                entries: [
                  ...current.entries.filter((entry) => entry.nodeId !== nodeId),
                  { nodeId, status: 'running', text: '' },
                ],
              }));
            } else if (message.event === 'text-delta' && payload.nodeId) {
              const nodeId = payload.nodeId;
              const delta = payload.delta ?? '';
              setState((current) => ({
                ...current,
                entries: current.entries.map((entry) =>
                  entry.nodeId === nodeId ? { ...entry, text: entry.text + delta } : entry,
                ),
              }));
            } else if (message.event === 'node-end' && payload.nodeId) {
              const nodeId = payload.nodeId;
              setState((current) => ({
                ...current,
                entries: current.entries.map((entry) =>
                  entry.nodeId === nodeId
                    ? { ...entry, status: 'done', outputs: payload.outputs }
                    : entry,
                ),
              }));
            } else if (message.event === 'error') {
              setState((current) => ({
                ...current,
                error: payload.message || '运行失败，请稍后重试',
                entries: current.entries.map((entry) =>
                  entry.status === 'running' ? { ...entry, status: 'done' } : entry,
                ),
              }));
            }
          }
        }

        setState((current) => ({ ...current, running: false }));
      } catch {
        if (controller.signal.aborted) {
          setState((current) => ({ ...current, running: false, error: RUN_STOPPED }));
          return;
        }
        setState((current) => ({ ...current, running: false, error: '运行失败，请稍后重试' }));
      }
    },
    [],
  );

  return { ...state, run, stop };
}
