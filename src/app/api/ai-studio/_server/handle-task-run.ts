import 'server-only';

import { after } from 'next/server';
import type { ProviderCredential } from '@/lib/model/types';
import { parseProviderConfigs } from '@/lib/model/settings';
import { parseUserLocation } from '@/app/api/geo/_server/parse-request';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import {
  AI_STUDIO_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_NOT_RUNNING_MESSAGE,
  AI_STUDIO_TASK_RUNNING_MESSAGE,
  AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
} from '@/app/api/ai-studio/_shared/constants';
import { GRAPH_START_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { outputsBeforeNode } from '@/app/api/workflow/_shared/rewind';
import type { NodeOutputMap, StartVariable, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { getStartVariableLabel } from '@/app/api/workflow/_shared/variable-label';
import { getWorkflow } from '@/app/api/workflow/_server/store';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { resolveStudioDecision } from './decision';
import { abortTaskRun, isTaskRunRegistered, releaseTaskRun, tryRegisterTaskRun } from './live';
import { runAiStudioTask } from './runner';
import { getStudio } from './studios';
import { beginTaskRun, getTask, stopTaskRun, type AiStudioTaskRecord } from './tasks';

function parseInputs(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const inputs: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string') return null;
    inputs[key] = value;
  }
  return inputs;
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

function startVariables(graph: WorkflowGraph): StartVariable[] | null {
  const start = graph.nodes.find((node) => node.data.kind === 'start');
  if (!start || start.data.kind !== 'start') return null;
  return start.data.variables;
}

/** 继续时用开始节点已经落下的输入，避免草稿被改空后把暂停跑失败。 */
function runInputs(graph: WorkflowGraph, task: AiStudioTaskRecord): Record<string, string> {
  const variables = startVariables(graph);
  const start = graph.nodes.find((node) => node.data.kind === 'start');
  const saved = start ? task.nodeOutputs[start.id] : undefined;
  if (!variables) return task.inputs;
  const inputs: Record<string, string> = {};
  for (const variable of variables) {
    inputs[variable.key] = saved?.[variable.key] ?? task.inputs[variable.key] ?? '';
  }
  return inputs;
}

/** 只保留开始节点声明过的变量，缺必填时返回提示。 */
function collectInputs(
  graph: WorkflowGraph,
  raw: Record<string, string>,
): { ok: true; inputs: Record<string, string> } | { ok: false; message: string } {
  const variables = startVariables(graph);
  if (!variables) return { ok: false, message: GRAPH_START_MESSAGE };
  const inputs: Record<string, string> = {};
  for (const variable of variables) {
    const value = raw[variable.key] ?? '';
    if (variable.required && !value.trim()) {
      return { ok: false, message: `请填写${getStartVariableLabel(variable)}` };
    }
    inputs[variable.key] = value;
  }
  return { ok: true, inputs };
}

type RunContext = {
  task: AiStudioTaskRecord;
  graph: WorkflowGraph;
  providerConfigs: ProviderCredential[];
  userLocation?: UserLocation;
};

function loadRunContext(
  studioId: string,
  taskId: string,
  body: { providerConfigs?: unknown; userLocation?: unknown },
): { ok: true; context: RunContext } | { ok: false; response: Response } {
  const studio = getStudio(studioId);
  if (!studio) {
    return {
      ok: false,
      response: jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404),
    };
  }
  const task = getTask(taskId);
  if (!task || task.studioId !== studioId) {
    return {
      ok: false,
      response: jsonFail(
        ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND,
        AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
        404,
      ),
    };
  }
  const workflow = getWorkflow(studio.workflowId);
  if (!workflow) {
    return {
      ok: false,
      response: jsonFail(ApiErrorCode.WORKFLOW_NOT_FOUND, AI_STUDIO_WORKFLOW_MISSING_MESSAGE, 404),
    };
  }
  const configs = parseProviderConfigs(body.providerConfigs);
  if (!configs.ok)
    return { ok: false, response: jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400) };
  return {
    ok: true,
    context: {
      task,
      graph: workflow.graph,
      providerConfigs: configs.providerConfigs,
      userLocation: parseUserLocation(body.userLocation),
    },
  };
}

function readJson(req: Request): Promise<unknown> {
  return req.json().catch(() => null);
}

/** 登记并在返回响应后开始后台运行。已在本进程跑时返回 409。 */
function launch(
  taskId: string,
  graph: WorkflowGraph,
  inputs: Record<string, string>,
  savedInputs: Record<string, string> | undefined,
  priorOutputs: NodeOutputMap | undefined,
  decisions: Record<string, { text: string }> | undefined,
  providerConfigs: ProviderCredential[],
  userLocation: UserLocation | undefined,
): Response {
  if (isTaskRunRegistered(taskId)) {
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_RUNNING, AI_STUDIO_TASK_RUNNING_MESSAGE, 409);
  }
  const controller = tryRegisterTaskRun(taskId);
  if (!controller) {
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_RUNNING, AI_STUDIO_TASK_RUNNING_MESSAGE, 409);
  }
  const started = beginTaskRun(taskId, {
    ...(savedInputs ? { inputs: savedInputs } : {}),
    nodeOutputs: priorOutputs ?? {},
  });
  if (!started) {
    releaseTaskRun(taskId);
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
  }
  after(() =>
    runAiStudioTask({
      taskId,
      graph,
      inputs,
      priorOutputs,
      decisions,
      providerConfigs,
      userLocation,
      controller,
    }),
  );
  return jsonOk({ id: taskId, status: 'running' as const });
}

/** POST .../run：从头跑，覆盖已有产出。图只用库里的，不接收客户端图。 */
export async function handleStartTaskRun(
  studioId: string,
  taskId: string,
  req: Request,
): Promise<Response> {
  const json = await readJson(req);
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const body = json as { inputs?: unknown; providerConfigs?: unknown; userLocation?: unknown };
  const loaded = loadRunContext(studioId, taskId, body);
  if (!loaded.ok) return loaded.response;
  const inputs = parseInputs(body.inputs);
  if (!inputs) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  const collected = collectInputs(loaded.context.graph, inputs);
  if (!collected.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, collected.message, 400);
  if (loaded.context.task.status === 'running' && isTaskRunRegistered(taskId)) {
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_RUNNING, AI_STUDIO_TASK_RUNNING_MESSAGE, 409);
  }
  return launch(
    taskId,
    loaded.context.graph,
    collected.inputs,
    collected.inputs,
    undefined,
    undefined,
    loaded.context.providerConfigs,
    loaded.context.userLocation,
  );
}

/** POST .../resume：从确认节点继续，不重跑已经完成的上游。 */
export async function handleResumeTaskRun(
  studioId: string,
  taskId: string,
  req: Request,
): Promise<Response> {
  const json = await readJson(req);
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const body = json as { confirm?: unknown; providerConfigs?: unknown; userLocation?: unknown };
  const loaded = loadRunContext(studioId, taskId, body);
  if (!loaded.ok) return loaded.response;
  if (loaded.context.task.status === 'running') {
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_RUNNING, AI_STUDIO_TASK_RUNNING_MESSAGE, 409);
  }
  const confirm = parseConfirm(body.confirm);
  if (!confirm) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  const decision = resolveStudioDecision(loaded.context.graph, loaded.context.task, confirm);
  if (!decision.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, decision.message, 400);
  const prior = outputsBeforeNode(
    loaded.context.graph,
    loaded.context.task.nodeOutputs,
    confirm.nodeId,
  );
  return launch(
    taskId,
    loaded.context.graph,
    runInputs(loaded.context.graph, loaded.context.task),
    undefined,
    prior,
    { [confirm.nodeId]: { text: decision.text } },
    loaded.context.providerConfigs,
    loaded.context.userLocation,
  );
}

/** POST .../stop：取消当前节点。已完成的节点留着。 */
export function handleStopTaskRun(studioId: string, taskId: string): Response {
  const studio = getStudio(studioId);
  if (!studio) return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
  const task = getTask(taskId);
  if (!task || task.studioId !== studioId) {
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, AI_STUDIO_TASK_NOT_FOUND_MESSAGE, 404);
  }
  if (!stopTaskRun(taskId)) {
    return jsonFail(ApiErrorCode.AI_STUDIO_TASK_RUNNING, AI_STUDIO_TASK_NOT_RUNNING_MESSAGE, 409);
  }
  abortTaskRun(taskId);
  return jsonOk({ id: taskId, status: 'stopped' as const });
}
