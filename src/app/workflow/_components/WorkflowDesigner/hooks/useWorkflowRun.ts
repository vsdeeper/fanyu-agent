import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProviderCredential } from '@/lib/model/types';
import { LLM_OUTPUT_FIELD } from '@/app/api/workflow/_shared/constants';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import type { WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import type { ConfirmMode, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { MIN_NODE_VISIBLE_MS, RUN_STOPPED } from '../constants';
import type { RunEntry } from '../RunPanel/RunPanel';
import {
  beginNode,
  canvasFromEntries,
  dwellRemaining,
  EMPTY_CANVAS,
  failNode,
  finishNode,
  markWaiting,
  settleCanvas,
  stopCanvas,
  type RunCanvas,
} from '../run-canvas';
import { consumeSseBuffer, type SseMessage } from '../sse';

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
  canvas: RunCanvas;
};

type RunContext = {
  workflowId: string;
  providerConfigs: ProviderCredential[];
  userLocation?: UserLocation;
};

type PlayEvent =
  | { type: 'node-start'; nodeId: string }
  | { type: 'text-delta'; nodeId: string; delta: string }
  | { type: 'node-end'; nodeId: string; outputs?: Record<string, string> }
  | { type: 'paused'; paused: WorkflowPause | null }
  | { type: 'done'; runId?: string }
  | { type: 'error'; message: string }
  | { type: 'stream-end' };

type SsePayload = {
  nodeId?: string;
  delta?: string;
  outputs?: Record<string, string>;
  message?: string;
  runId?: string;
  mode?: string;
  preview?: string;
  choices?: unknown;
};

type PlayQueue = {
  push: (event: PlayEvent) => void;
  /** drop 为真时丢掉还没播放的事件。正常结束要留着，否则收尾的 stream-end 会被清掉。 */
  close: (drop?: boolean) => void;
  next: () => Promise<PlayEvent | null>;
};

const INITIAL: RunState = {
  running: false,
  entries: [],
  error: null,
  paused: null,
  canvas: EMPTY_CANVAS,
};

function isChoice(value: unknown): value is WorkflowChoice {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' && typeof row.title === 'string' && typeof row.detail === 'string'
  );
}

function readPause(payload: SsePayload): WorkflowPause | null {
  if (!payload.runId || !payload.nodeId) return null;
  if (payload.mode !== 'choice' && payload.mode !== 'text') return null;
  const choices = Array.isArray(payload.choices)
    ? payload.choices.filter(isChoice).map((choice) => ({
        ...choice,
        summary: typeof choice.summary === 'string' ? choice.summary : '',
      }))
    : [];
  return {
    runId: payload.runId,
    nodeId: payload.nodeId,
    mode: payload.mode,
    preview: payload.preview ?? '',
    choices,
  };
}

function createPlayQueue(): PlayQueue {
  const items: PlayEvent[] = [];
  let waiting: ((event: PlayEvent | null) => void) | null = null;
  let closed = false;

  return {
    push(event) {
      if (closed) return;
      if (waiting) {
        const resolve = waiting;
        waiting = null;
        resolve(event);
        return;
      }
      items.push(event);
    },
    close(drop = false) {
      if (closed) return;
      closed = true;
      if (drop) items.length = 0;
      waiting?.(null);
      waiting = null;
    },
    next() {
      const item = items.shift();
      if (item) return Promise.resolve(item);
      if (closed) return Promise.resolve(null);
      return new Promise((resolve) => {
        waiting = resolve;
      });
    },
  };
}

/** 补足最短停留。停止信号到来时立刻返回，避免停在半截补时上。 */
function waitForDwell(shownAt: number, signal: AbortSignal): Promise<void> {
  const remaining = dwellRemaining(shownAt, Date.now(), MIN_NODE_VISIBLE_MS);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(finish, remaining);
    const onAbort = () => finish();
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve();
    }
    if (signal.aborted) {
      finish();
      return;
    }
    signal.addEventListener('abort', onAbort);
  });
}

function toPlayEvent(message: SseMessage): PlayEvent | null {
  let payload: SsePayload;
  try {
    payload = JSON.parse(message.data) as SsePayload;
  } catch {
    return { type: 'error', message: '运行失败，请稍后重试' };
  }
  if (message.event === 'node-start' && payload.nodeId) {
    return { type: 'node-start', nodeId: payload.nodeId };
  }
  if (message.event === 'text-delta' && payload.nodeId) {
    return { type: 'text-delta', nodeId: payload.nodeId, delta: payload.delta ?? '' };
  }
  if (message.event === 'node-end' && payload.nodeId) {
    return { type: 'node-end', nodeId: payload.nodeId, outputs: payload.outputs };
  }
  if (message.event === 'paused') return { type: 'paused', paused: readPause(payload) };
  if (message.event === 'done') return { type: 'done', runId: payload.runId };
  if (message.event === 'error') {
    return { type: 'error', message: payload.message || '运行失败，请稍后重试' };
  }
  return null;
}

function upsertRunning(entries: RunEntry[], nodeId: string): RunEntry[] {
  return [
    ...entries.filter((entry) => entry.nodeId !== nodeId),
    { nodeId, status: 'running', text: '' },
  ];
}

function finishEntry(
  entries: RunEntry[],
  nodeId: string,
  outputs?: Record<string, string>,
): RunEntry[] {
  return entries.map((entry) =>
    entry.nodeId === nodeId
      ? {
          ...entry,
          status: 'done',
          outputs,
          ...(typeof outputs?.[LLM_OUTPUT_FIELD] === 'string'
            ? { text: outputs[LLM_OUTPUT_FIELD] }
            : {}),
        }
      : entry,
  );
}

function failEntries(entries: RunEntry[]): RunEntry[] {
  return entries.map((entry) =>
    entry.status === 'running' ? { ...entry, status: 'failed' } : entry,
  );
}

type PlayRefs = {
  generation: number;
  generationRef: { current: number };
  pausedRef: { current: WorkflowPause | null };
  runIdRef: { current: string | null };
  apply: (recipe: (current: RunState) => RunState) => void;
};

/**
 * 按到达顺序播放事件。快节点在点亮后补足最短停留再切走。
 * 正文增量只改运行区条目，不换画布对象，避免每个字都重绘节点。
 */
async function playQueue(queue: PlayQueue, signal: AbortSignal, refs: PlayRefs): Promise<void> {
  let shownId: string | null = null;
  let shownAt = 0;
  const stale = () => signal.aborted || refs.generation !== refs.generationRef.current;

  for (;;) {
    if (stale()) return;
    const event = await queue.next();
    if (stale()) return;
    if (!event) return;

    if (event.type === 'node-start') {
      shownId = event.nodeId;
      shownAt = Date.now();
      refs.apply((current) => ({
        ...current,
        canvas: beginNode(current.canvas, event.nodeId),
        entries: upsertRunning(current.entries, event.nodeId),
      }));
      continue;
    }

    if (event.type === 'text-delta') {
      const nodeId = event.nodeId;
      const delta = event.delta;
      refs.apply((current) => ({
        ...current,
        entries: current.entries.map((entry) =>
          entry.nodeId === nodeId ? { ...entry, text: entry.text + delta } : entry,
        ),
      }));
      continue;
    }

    if (event.type === 'node-end') {
      if (shownId === event.nodeId) {
        await waitForDwell(shownAt, signal);
        if (stale()) return;
        shownId = null;
        shownAt = 0;
      }
      const nodeId = event.nodeId;
      const outputs = event.outputs;
      refs.apply((current) => ({
        ...current,
        canvas: finishNode(current.canvas, nodeId, outputs),
        entries: finishEntry(current.entries, nodeId, outputs),
      }));
      continue;
    }

    if (event.type === 'paused') {
      if (refs.generation === refs.generationRef.current) {
        refs.pausedRef.current = event.paused;
        if (event.paused) refs.runIdRef.current = event.paused.runId;
      }
      refs.apply((current) => ({
        ...current,
        running: false,
        paused: event.paused,
        canvas: event.paused
          ? markWaiting(current.canvas, event.paused.nodeId)
          : settleCanvas(current.canvas),
      }));
      continue;
    }

    if (event.type === 'done') {
      if (refs.generation === refs.generationRef.current) {
        if (event.runId) refs.runIdRef.current = event.runId;
        refs.pausedRef.current = null;
      }
      refs.apply((current) => ({ ...current, paused: null }));
      continue;
    }

    if (event.type === 'error') {
      const failedId = shownId;
      if (failedId) {
        await waitForDwell(shownAt, signal);
        if (stale()) return;
        shownId = null;
        shownAt = 0;
      }
      if (refs.generation === refs.generationRef.current) refs.pausedRef.current = null;
      refs.apply((current) => ({
        ...current,
        running: false,
        paused: null,
        error: event.message,
        canvas: failNode(current.canvas, failedId),
        entries: failEntries(current.entries),
      }));
      continue;
    }

    refs.apply((current) => ({
      ...current,
      running: false,
      canvas: settleCanvas(current.canvas),
    }));
  }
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
 * 事件先入队再播放，使用户能看清瞬间完成的节点。用户停止或离开页面时中止请求。
 * 停在确认节点后可以继续，包括刷新后从记录恢复的那次。
 */
export function useWorkflowRun() {
  const [state, setState] = useState<RunState>(INITIAL);
  const abortRef = useRef<AbortController | null>(null);
  const contextRef = useRef<RunContext | null>(null);
  const pausedRef = useRef<WorkflowPause | null>(null);
  const runIdRef = useRef<string | null>(null);
  const generationRef = useRef(0);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const consume = useCallback(
    async (response: Response, generation: number, signal: AbortSignal) => {
      const apply = (recipe: (current: RunState) => RunState) => {
        if (generation !== generationRef.current) return;
        setState(recipe);
      };

      if (!response.ok || !response.body) {
        let message = '运行失败，请稍后重试';
        try {
          const body = (await response.json()) as { message?: string };
          if (body.message) message = body.message;
        } catch {
          /* 保持兜底文案 */
        }
        apply((current) => ({
          ...current,
          running: false,
          error: message,
          canvas: settleCanvas(current.canvas),
        }));
        return;
      }

      const queue = createPlayQueue();
      const playing = playQueue(queue, signal, {
        generation,
        generationRef,
        pausedRef,
        runIdRef,
        apply,
      });

      let failure: unknown;
      try {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          if (signal.aborted) break;
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          const consumed = consumeSseBuffer(buffer);
          buffer = consumed.rest;
          for (const message of consumed.messages) {
            const event = toPlayEvent(message);
            if (event) queue.push(event);
          }
        }
        if (!signal.aborted) queue.push({ type: 'stream-end' });
      } catch (err) {
        failure = err;
      } finally {
        queue.close(Boolean(failure) || signal.aborted);
      }

      await playing;
      if (failure) throw failure;
      if (signal.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
    },
    [],
  );

  const run = useCallback(
    async (
      workflowId: string,
      inputs: Record<string, string>,
      providerConfigs: ProviderCredential[],
      live: LiveWorkflow,
      userLocation?: UserLocation,
    ) => {
      abortRef.current?.abort();
      const generation = generationRef.current + 1;
      generationRef.current = generation;
      const controller = new AbortController();
      abortRef.current = controller;
      contextRef.current = { workflowId, providerConfigs, userLocation };
      pausedRef.current = null;
      runIdRef.current = null;
      setState({
        running: true,
        entries: [],
        error: null,
        paused: null,
        canvas: { ...EMPTY_CANVAS, animated: true },
      });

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
        await consume(response, generation, controller.signal);
        return accepted;
      } catch {
        if (generation !== generationRef.current) return accepted;
        if (controller.signal.aborted) {
          setState((current) => ({
            ...current,
            running: false,
            error: RUN_STOPPED,
            canvas: stopCanvas(current.canvas),
          }));
          return accepted;
        }
        setState((current) => ({
          ...current,
          running: false,
          error: '运行失败，请稍后重试',
          canvas: failNode(current.canvas, current.canvas.currentId),
          entries: failEntries(current.entries),
        }));
        return false;
      }
    },
    [consume],
  );

  /**
   * 把已落库的运行填回运行区和画布。
   * 跑完和暂停都记下 runId，刷新后仍可从确认卡重选并继续。完成路径只留静态颜色，不重播动效。
   */
  const hydrate = useCallback((input: HydrateInput) => {
    pausedRef.current = input.paused;
    runIdRef.current = input.runId;
    contextRef.current = {
      workflowId: input.workflowId,
      providerConfigs: input.providerConfigs,
    };
    setState({
      running: false,
      entries: input.entries,
      error: null,
      paused: input.paused,
      canvas: canvasFromEntries(input.entries, input.paused?.nodeId ?? null),
    });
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
      const generation = generationRef.current + 1;
      generationRef.current = generation;
      const controller = new AbortController();
      abortRef.current = controller;
      // 重跑时只保留到这张确认卡，下游等节点重新开始后再出现。
      setState((current) => {
        const index = current.entries.findIndex((entry) => entry.nodeId === confirm.nodeId);
        const samePause = current.paused?.nodeId === confirm.nodeId;
        const entries = index === -1 ? current.entries : current.entries.slice(0, index + 1);
        return {
          ...current,
          running: true,
          error: null,
          paused: samePause ? current.paused : null,
          entries,
          canvas: {
            ...canvasFromEntries(entries, samePause ? confirm.nodeId : null),
            animated: true,
          },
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
        await consume(response, generation, controller.signal);
        return accepted;
      } catch {
        if (generation !== generationRef.current) return accepted;
        if (controller.signal.aborted) {
          setState((current) => ({
            ...current,
            running: false,
            error: RUN_STOPPED,
            canvas: stopCanvas(current.canvas),
          }));
          return accepted;
        }
        setState((current) => ({
          ...current,
          running: false,
          error: '运行失败，请稍后重试',
          canvas: failNode(current.canvas, current.canvas.currentId),
          entries: failEntries(current.entries),
        }));
        return false;
      }
    },
    [consume],
  );

  return { ...state, run, stop, resume, hydrate };
}
