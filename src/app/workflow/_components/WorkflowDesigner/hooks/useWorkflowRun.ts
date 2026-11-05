import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProviderCredential } from '@/app/api/chat/_shared/chat-settings';
import { LLM_OUTPUT_FIELD } from '@/app/api/workflow/_shared/constants';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import type { WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import type { ConfirmMode, WorkflowGraph } from '@/app/api/workflow/_shared/types';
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
  nodeId: string;
  optionId?: string;
  text: string;
};

/** 画布上当前的名称和图。运行请求会带上，服务端在内容有变化时先入库。 */
export type LiveWorkflow = {
  name: string;
  graph: WorkflowGraph;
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

type HydrateInput = {
  workflowId: string;
  providerConfigs: ProviderCredential[];
  runId: string | null;
  entries: RunEntry[];
  paused: WorkflowPause | null;
};

/**
 * 请求运行接口并消费 SSE。
 * 用户停止或离开页面时中止请求。停在确认节点后可以继续，包括刷新后从记录恢复的那次。
 */
export function useWorkflowRun() {
  const [state, setState] = useState<RunState>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);
  const contextRef = useRef<RunContext | null>(null);
  const pausedRef = useRef<WorkflowPause | null>(null);
  const runIdRef = useRef<string | null>(null);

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
                ? {
                    ...entry,
                    status: 'done',
                    outputs: payload.outputs,
                    ...(typeof payload.outputs?.[LLM_OUTPUT_FIELD] === 'string'
                      ? { text: payload.outputs[LLM_OUTPUT_FIELD] }
                      : {}),
                  }
                : entry,
            ),
          }));
        } else if (message.event === 'paused') {
          const paused = readPause(payload);
          pausedRef.current = paused;
          if (paused) runIdRef.current = paused.runId;
          setState((current) => ({ ...current, running: false, paused }));
        } else if (message.event === 'done') {
          if (payload.runId) runIdRef.current = payload.runId;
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
      live: LiveWorkflow,
      userLocation?: UserLocation,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      contextRef.current = { workflowId, providerConfigs, userLocation };
      pausedRef.current = null;
      runIdRef.current = null;
      setState({ running: true, entries: [], error: null, paused: null });

      let accepted = false;
      try {
        const response = await fetch(`/api/workflow/${encodeURIComponent(workflowId)}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: live.name,
            graph: live.graph,
            inputs,
            providerConfigs,
            ...(userLocation ? { userLocation } : {}),
          }),
          signal: controller.signal,
        });
        accepted = response.ok;
        await consume(response);
        return accepted;
      } catch {
        if (controller.signal.aborted) {
          setState((current) => ({ ...current, running: false, error: RUN_STOPPED }));
          return accepted;
        }
        setState((current) => ({ ...current, running: false, error: '运行失败，请稍后重试' }));
        return false;
      }
    },
    [consume],
  );

  /**
   * 把已落库的运行填回运行区。
   * 跑完和暂停都记下 runId，刷新后仍可从确认卡重选并继续。
   */
  const hydrate = useCallback((input: HydrateInput) => {
    pausedRef.current = input.paused;
    runIdRef.current = input.runId;
    contextRef.current = {
      workflowId: input.workflowId,
      providerConfigs: input.providerConfigs,
    };
    setState({ running: false, entries: input.entries, error: null, paused: input.paused });
  }, []);

  const resume = useCallback(
    async (
      confirm: WorkflowResume,
      providerConfigs: ProviderCredential[],
      live: LiveWorkflow,
      userLocation?: UserLocation,
    ) => {
      const context = contextRef.current;
      const runId = runIdRef.current;
      if (!context || !runId) return false;
      const location = userLocation ?? context.userLocation;
      contextRef.current = {
        workflowId: context.workflowId,
        providerConfigs,
        ...(location ? { userLocation: location } : {}),
      };
      if (pausedRef.current?.nodeId !== confirm.nodeId) pausedRef.current = null;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      // 重跑时只保留到这张确认卡，下游等节点重新开始后再出现。
      setState((current) => {
        const index = current.entries.findIndex((entry) => entry.nodeId === confirm.nodeId);
        const samePause = current.paused?.nodeId === confirm.nodeId;
        return {
          ...current,
          running: true,
          error: null,
          paused: samePause ? current.paused : null,
          entries: index === -1 ? current.entries : current.entries.slice(0, index + 1),
        };
      });

      let accepted = false;
      try {
        const response = await fetch(
          `/api/workflow/${encodeURIComponent(context.workflowId)}/run`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              runId,
              name: live.name,
              graph: live.graph,
              confirm: {
                nodeId: confirm.nodeId,
                text: confirm.text,
                ...(confirm.optionId ? { optionId: confirm.optionId } : {}),
              },
              providerConfigs,
              ...(location ? { userLocation: location } : {}),
            }),
            signal: controller.signal,
          },
        );
        accepted = response.ok;
        await consume(response);
        return accepted;
      } catch {
        if (controller.signal.aborted) {
          setState((current) => ({ ...current, running: false, error: RUN_STOPPED }));
          return accepted;
        }
        setState((current) => ({ ...current, running: false, error: '运行失败，请稍后重试' }));
        return false;
      }
    },
    [consume],
  );

  return { ...state, run, stop, resume, hydrate };
}
