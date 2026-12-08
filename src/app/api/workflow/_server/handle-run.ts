import 'server-only';

import type { ProviderCredential } from '@/lib/model/types';
import { parseProviderConfigs } from '@/lib/model/settings';
import { parseUserLocation } from '@/app/api/geo/_server/parse-request';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { parseWorkflowChoices, readIncomingChoiceText, readIncomingText } from '../_shared/choices';
import {
  CONFIRM_CHOICE_REQUIRED_MESSAGE,
  CONFIRM_NODE_CHANGED_MESSAGE,
  CONFIRM_NO_CHOICES_MESSAGE,
  CONFIRM_TEXT_REQUIRED_MESSAGE,
  RUN_NOT_FOUND_MESSAGE,
  RUN_NOT_PAUSED_MESSAGE,
  SERVICE_UNAVAILABLE_MESSAGE,
  WORKFLOW_NAME_CONFLICT_MESSAGE,
  WORKFLOW_BOUND_MESSAGE,
  WORKFLOW_NOT_FOUND_MESSAGE,
} from '../_shared/constants';
import {
  executeWorkflow,
  WorkflowAbortedError,
  WorkflowExecutionError,
  type ExecuteWorkflowResult,
} from '../_shared/execute';
import type { NodeOutputMap, WorkflowGraph, WorkflowRunView } from '../_shared/types';
import { sameWorkflowContent } from '../_shared/content-snapshot';
import { parseWorkflowGraph, parseWorkflowName } from '../_shared/parse-graph';
import { outputsBeforeNode } from '../_shared/rewind';
import { runWorkflowLlm } from './run-llm';
import { createWorkflowSpeechRunner } from './run-speech';
import {
  clearWorkflowRunsAndAudio,
  createWorkflowRun,
  getLatestWorkflowRun,
  getWorkflowRun,
  removeDiscardedRunAudio,
  updateWorkflowRun,
  type WorkflowRunRecord,
} from './runs';
import { getWorkflow, updateWorkflow, WorkflowNameConflictError } from './store';
import { WorkflowBoundError } from '@/app/api/ai-studio/_server/bindings';

function parseInputs(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const inputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') return null;
    inputs[key] = value;
  }
  return inputs;
}

/**
 * 用请求里的当前图执行。
 * 名称、节点、连线、排布、视口、锁定或右栏和库里不同时先写入，避免继续仍跑旧图。
 */
function acceptLiveGraph(
  id: string,
  rawName: unknown,
  rawGraph: unknown,
): { ok: true; graph: WorkflowGraph } | { ok: false; response: Response } {
  const detail = getWorkflow(id);
  if (!detail) {
    return {
      ok: false,
      response: jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, WORKFLOW_NOT_FOUND_MESSAGE, 404),
    };
  }
  const parsedName = parseWorkflowName(rawName);
  if (!parsedName.ok)
    return { ok: false, response: jsonFail(ApiErrorCode.INVALID_PARAMS, parsedName.message, 400) };
  const parsed = parseWorkflowGraph(rawGraph);
  if (!parsed.ok)
    return { ok: false, response: jsonFail(ApiErrorCode.INVALID_PARAMS, parsed.message, 400) };
  if (!sameWorkflowContent(parsedName.name, parsed.graph, detail.name, detail.graph)) {
    try {
      updateWorkflow(id, { name: parsedName.name, graph: parsed.graph });
    } catch (err) {
      if (err instanceof WorkflowNameConflictError) {
        return {
          ok: false,
          response: jsonFail(
            ApiErrorCode.WORKFLOW_NAME_CONFLICT,
            WORKFLOW_NAME_CONFLICT_MESSAGE,
            409,
          ),
        };
      }
      if (err instanceof WorkflowBoundError) {
        return {
          ok: false,
          response: jsonFail(ApiErrorCode.WORKFLOW_BOUND, WORKFLOW_BOUND_MESSAGE, 409),
        };
      }
      console.error('[workflow] save live graph failed', err);
      return {
        ok: false,
        response: jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500),
      };
    }
  }
  return { ok: true, graph: parsed.graph };
}

function parseConfirm(raw: unknown): { nodeId: string; text: string; optionId?: string } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const body = raw as { nodeId?: unknown; text?: unknown; optionId?: unknown };
  if (typeof body.nodeId !== 'string' || !body.nodeId.trim()) return null;
  if (typeof body.text !== 'string') return null;
  if (body.optionId !== undefined && typeof body.optionId !== 'string') return null;
  return {
    nodeId: body.nodeId.trim(),
    text: body.text,
    ...(typeof body.optionId === 'string' ? { optionId: body.optionId } : {}),
  };
}

/**
 * 核对这次继续对应的确认节点，并得到要写入下游的正文。
 * 选择模式必须点中当前列表里的一项，正文允许用户改过。
 * 已经选过的确认节点可以重选，这时从该节点重新往下执行。
 */
function resolveDecision(
  graph: WorkflowGraph,
  run: WorkflowRunRecord,
  confirm: { nodeId: string; text: string; optionId?: string },
): { ok: true; text: string } | { ok: false; message: string } {
  const node = graph.nodes.find((item) => item.id === confirm.nodeId);
  if (!node || node.data.kind !== 'confirm') {
    return { ok: false, message: CONFIRM_NODE_CHANGED_MESSAGE };
  }
  const atPause = run.status === 'paused' && run.pausedNodeId === node.id;
  const revisited =
    (run.status === 'done' || run.status === 'paused') && Boolean(run.nodeOutputs[node.id]);
  if (!atPause && !revisited) {
    return { ok: false, message: RUN_NOT_PAUSED_MESSAGE };
  }

  const source = outputsBeforeNode(graph, run.nodeOutputs, node.id);
  const text = confirm.text.trim();
  if (node.data.mode === 'text') {
    if (!text) return { ok: false, message: CONFIRM_TEXT_REQUIRED_MESSAGE };
    return { ok: true, text };
  }

  const choices = parseWorkflowChoices(readIncomingChoiceText(graph, node.id, source));
  if (choices.length === 0) return { ok: false, message: CONFIRM_NO_CHOICES_MESSAGE };
  const match = choices.find((item) => item.id === confirm.optionId);
  if (!match) return { ok: false, message: CONFIRM_CHOICE_REQUIRED_MESSAGE };
  if (!text) return { ok: false, message: CONFIRM_TEXT_REQUIRED_MESSAGE };
  return { ok: true, text };
}

function rememberRun(
  workflowId: string,
  inputs: Record<string, string>,
  currentId: string | null,
  result: ExecuteWorkflowResult,
): string {
  const pausedNodeId = result.status === 'paused' ? result.nodeId : null;
  const status = result.status === 'paused' ? 'paused' : 'done';
  if (!currentId) {
    return createWorkflowRun({
      workflowId,
      status,
      inputs,
      nodeOutputs: result.nodeOutputs,
      pausedNodeId,
    }).id;
  }
  updateWorkflowRun(currentId, {
    status,
    nodeOutputs: result.nodeOutputs,
    pausedNodeId,
  });
  return currentId;
}

function sseResponse(
  req: Request,
  task: (send: (event: string, data: unknown) => void) => Promise<void>,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      try {
        await task(send);
      } catch (err) {
        if (req.signal.aborted || err instanceof WorkflowAbortedError) return;
        const message =
          err instanceof WorkflowExecutionError ? err.message : SERVICE_UNAVAILABLE_MESSAGE;
        if (!(err instanceof WorkflowExecutionError)) console.error('[workflow] run failed', err);
        send('error', { message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}

/**
 * 暂停点不落选项列表，只留已完成节点的正文。
 * 确认节点还在时，按当时的上游正文重算预览和选项，回来才能继续。
 */
function readPaused(graph: WorkflowGraph, run: WorkflowRunRecord): WorkflowRunView['paused'] {
  if (run.status !== 'paused' || !run.pausedNodeId) return null;
  const node = graph.nodes.find((item) => item.id === run.pausedNodeId);
  if (!node || node.data.kind !== 'confirm') return null;
  const preview = readIncomingText(graph, node.id, run.nodeOutputs);
  return {
    nodeId: node.id,
    mode: node.data.mode,
    preview,
    choices:
      node.data.mode === 'choice'
        ? parseWorkflowChoices(readIncomingChoiceText(graph, node.id, run.nodeOutputs))
        : [],
  };
}

function toRunView(graph: WorkflowGraph, run: WorkflowRunRecord): WorkflowRunView | null {
  if (run.status === 'abandoned') return null;
  return {
    id: run.id,
    status: run.status,
    inputs: run.inputs,
    nodeOutputs: run.nodeOutputs,
    paused: readPaused(graph, run),
  };
}

/**
 * GET /api/workflow/[id]/run
 * 没有有效运行时 data 为 null，设计器按空白运行页处理。
 */
export function handleGetLatestRun(id: string): Response {
  try {
    const detail = getWorkflow(id);
    if (!detail) return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, WORKFLOW_NOT_FOUND_MESSAGE, 404);
    const run = getLatestWorkflowRun(id);
    if (!run) return jsonOk<WorkflowRunView | null>(null);
    const view = toRunView(detail.graph, run);
    return jsonOk<WorkflowRunView | null>(view);
  } catch (err) {
    console.error('[workflow] latest run failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/**
 * POST /api/workflow/[id]/run
 * 开始或继续时返回 SSE：node-start、text-delta、node-end、paused、done、error。
 */
export async function handleRunWorkflow(id: string, req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }

  const body = json as {
    runId?: unknown;
    confirm?: unknown;
    providerConfigs?: unknown;
    inputs?: unknown;
    userLocation?: unknown;
    name?: unknown;
    graph?: unknown;
  };

  const configs = parseProviderConfigs(body.providerConfigs);
  if (!configs.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400);
  const userLocation = parseUserLocation(body.userLocation);
  const live = acceptLiveGraph(id, body.name, body.graph);
  if (!live.ok) return live.response;

  if (typeof body.runId === 'string' && body.runId.trim()) {
    const run = getWorkflowRun(body.runId.trim());
    if (!run || run.workflowId !== id) {
      return jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, RUN_NOT_FOUND_MESSAGE, 404);
    }
    const confirm = parseConfirm(body.confirm);
    if (!confirm) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
    const decision = resolveDecision(live.graph, run, confirm);
    if (!decision.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, decision.message, 400);
    const priorOutputs = outputsBeforeNode(live.graph, run.nodeOutputs, confirm.nodeId);
    removeDiscardedRunAudio(run.nodeOutputs, priorOutputs);
    return sseResponse(req, (send) =>
      streamExecution({
        send,
        req,
        workflowId: id,
        runId: run.id,
        graph: live.graph,
        inputs: run.inputs,
        priorOutputs,
        decisions: { [confirm.nodeId]: { text: decision.text } },
        providerConfigs: configs.providerConfigs,
        userLocation,
      }),
    );
  }

  const inputs = parseInputs(body.inputs);
  if (!inputs) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  clearWorkflowRunsAndAudio(id);

  return sseResponse(req, (send) =>
    streamExecution({
      send,
      req,
      workflowId: id,
      runId: null,
      graph: live.graph,
      inputs,
      providerConfigs: configs.providerConfigs,
      userLocation,
    }),
  );
}

async function streamExecution(args: {
  send: (event: string, data: unknown) => void;
  req: Request;
  workflowId: string;
  runId: string | null;
  graph: WorkflowGraph;
  inputs: Record<string, string>;
  priorOutputs?: NodeOutputMap;
  decisions?: Record<string, { text: string }>;
  providerConfigs: ProviderCredential[];
  userLocation?: UserLocation;
}): Promise<void> {
  const { send, req } = args;
  try {
    const result = await executeWorkflow({
      graph: args.graph,
      inputs: args.inputs,
      priorOutputs: args.priorOutputs,
      decisions: args.decisions,
      signal: req.signal,
      onNodeStart: (nodeId) => send('node-start', { nodeId }),
      onNodeEnd: (nodeId, outputs) => send('node-end', { nodeId, outputs }),
      runLlm: (llm) =>
        runWorkflowLlm({
          ...llm,
          providerConfigs: args.providerConfigs,
          userLocation: args.userLocation,
          signal: req.signal,
          onDelta: (delta) => send('text-delta', { nodeId: llm.nodeId, delta }),
        }),
      runSpeech: createWorkflowSpeechRunner(args.providerConfigs),
    });
    const savedId = rememberRun(args.workflowId, args.inputs, args.runId, result);
    if (result.status === 'paused') {
      send('paused', {
        runId: savedId,
        nodeId: result.nodeId,
        mode: result.mode,
        preview: result.preview,
        ...(result.choices ? { choices: result.choices } : {}),
      });
      return;
    }
    send('done', { runId: savedId, outputs: result.outputs });
  } catch (err) {
    if (args.runId && !req.signal.aborted && !(err instanceof WorkflowAbortedError)) {
      const prior = args.priorOutputs ?? {};
      updateWorkflowRun(args.runId, {
        status: 'failed',
        nodeOutputs: prior,
        pausedNodeId: null,
      });
    }
    throw err;
  }
}
