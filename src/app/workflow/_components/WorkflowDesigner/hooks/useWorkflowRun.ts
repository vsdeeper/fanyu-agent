import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProviderCredential } from '@/app/api/chat/_shared/chat-settings';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import type { WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import type { ConfirmMode } from '@/app/api/workflow/_shared/types';
import { RUN_STOPPED } from '../constants';
import type { RunEntry } from '../RunPanel/RunPanel';
import { consumeSseBuffer } from '../sse';

export type WorkflowPause = {
  runId: string;
  nodeId: string;
  mode: ConfirmMode;
  preview: string;
  choices: WorkflowChoice[];
};

export type WorkflowResume = {
  optionId?: string;
  text: string;
};

type RunState = {
  running: boolean;
  entries: RunEntry[];
  error: string | null;
  paused: WorkflowPause | null;
};

type RunContext = {
  workflowId: string;
  providerConfigs: ProviderCredential[];
  userLocation?: UserLocation;
};

const INITIAL: RunState = { running: false, entries: [], error: null, paused: null };

function isChoice(value: unknown): value is WorkflowChoice {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' && typeof row.title === 'string' && typeof row.detail === 'string'
  );
}

function readPause(payload: {
  runId?: string;
  nodeId?: string;
  mode?: string;
  preview?: string;
  choices?: unknown;
}): WorkflowPause | null {
  if (!payload.runId || !payload.nodeId) return null;
  if (payload.mode !== 'choice' && payload.mode !== 'text') return null;
  const choices = Array.isArray(payload.choices) ? payload.choices.filter(isChoice) : [];
  return {
    runId: payload.runId,
    nodeId: payload.nodeId,
    mode: payload.mode,
    preview: payload.preview ?? '',
    choices,
  };
}

/**
 * 请求运行接口并消费 SSE。
 * 用户停止或离开页面时中止请求。停在确认节点后，同一次页面会话里可以继续。
 */
export function useWorkflowRun() {
  const [state, setState] = useState<RunState>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);
  const contextRef = useRef<RunContext | null>(null);
  const pausedRef = useRef<WorkflowPause | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const consume = useCallback(async (response: Response) => {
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
          runId?: string;
          mode?: string;
          preview?: string;
          choices?: unknown;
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
        } else if (message.event === 'paused') {
          const paused = readPause(payload);
          pausedRef.current = paused;
          setState((current) => ({ ...current, running: false, paused }));
        } else if (message.event === 'done') {
          pausedRef.current = null;
          setState((current) => ({ ...current, paused: null }));
        } else if (message.event === 'error') {
          pausedRef.current = null;
          setState((current) => ({
            ...current,
            paused: null,
            error: payload.message || '运行失败，请稍后重试',
            entries: current.entries.map((entry) =>
              entry.status === 'running' ? { ...entry, status: 'done' } : entry,
            ),
          }));
        }
      }
    }

    setState((current) => ({ ...current, running: false }));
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
      contextRef.current = { workflowId, providerConfigs, userLocation };
      pausedRef.current = null;
      setState({ running: true, entries: [], error: null, paused: null });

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
        await consume(response);
      } catch {
        if (controller.signal.aborted) {
          setState((current) => ({ ...current, running: false, error: RUN_STOPPED }));
          return;
        }
        setState((current) => ({ ...current, running: false, error: '运行失败，请稍后重试' }));
      }
    },
    [consume],
  );

  const resume = useCallback(
    async (confirm: WorkflowResume) => {
      const context = contextRef.current;
      const paused = pausedRef.current;
      if (!context || !paused) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setState((current) => ({ ...current, running: true, error: null }));

      try {
        const response = await fetch(
          `/api/workflow/${encodeURIComponent(context.workflowId)}/run`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              runId: paused.runId,
              confirm: {
                nodeId: paused.nodeId,
                text: confirm.text,
                ...(confirm.optionId ? { optionId: confirm.optionId } : {}),
              },
              providerConfigs: context.providerConfigs,
              ...(context.userLocation ? { userLocation: context.userLocation } : {}),
            }),
            signal: controller.signal,
          },
        );
        await consume(response);
      } catch {
        if (controller.signal.aborted) {
          setState((current) => ({ ...current, running: false, error: RUN_STOPPED }));
          return;
        }
        setState((current) => ({ ...current, running: false, error: '运行失败，请稍后重试' }));
      }
    },
    [consume],
  );

  return { ...state, run, stop, resume };
}
