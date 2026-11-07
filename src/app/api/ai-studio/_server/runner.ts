import 'server-only';

import type { ProviderCredential } from '@/app/api/chat/_shared/chat-settings';
import type { UserLocation } from '@/app/api/geo/_shared/types';
import { parseWorkflowChoices, workflowChoicesMissing } from '@/app/api/workflow/_shared/choices';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import {
  executeWorkflow,
  WorkflowAbortedError,
  WorkflowExecutionError,
} from '@/app/api/workflow/_shared/execute';
import type { NodeOutputMap, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { runWorkflowLlm } from '@/app/api/workflow/_server/run-llm';
import { CHOICE_REPAIR_INSTRUCTIONS } from './constants';
import {
  abortTaskRun,
  beginTaskRunNode,
  clearTaskRunText,
  noteTaskRunText,
  releaseTaskRun,
} from './live';
import { settleTaskRun, writeTaskProgress } from './tasks';

/**
 * 提示词要求可选项、正文里却没有时，再要一次 JSON。
 * 补要失败就保留原文，确认卡仍提示没有可选项，不把整次任务打成失败。
 */
async function finishLlmText(llm: Parameters<typeof runWorkflowLlm>[0]): Promise<string> {
  const text = await runWorkflowLlm(llm);
  if (!workflowChoicesMissing(llm.system, text)) return text;
  try {
    const repair = await runWorkflowLlm({
      ...llm,
      system: CHOICE_REPAIR_INSTRUCTIONS,
      user: text,
      useLocation: false,
      webSearch: false,
      onDelta: () => undefined,
    });
    if (parseWorkflowChoices(repair).length === 0) return text;
    return `${text.trimEnd()}\n\n${repair.trim()}`;
  } catch (err) {
    if (llm.signal?.aborted || err instanceof WorkflowAbortedError) throw err;
    return text;
  }
}

/**
 * 在请求返回之后把这条任务跑完。
 * 不用请求的 AbortSignal：用户离开或刷新页面不能取消这次运行，只有停止会中止当前节点。
 */
export async function runAiStudioTask(input: {
  taskId: string;
  graph: WorkflowGraph;
  inputs: Record<string, string>;
  priorOutputs?: NodeOutputMap;
  decisions?: Record<string, { text: string }>;
  providerConfigs: ProviderCredential[];
  userLocation?: UserLocation;
  controller: AbortController;
}): Promise<void> {
  const nodeOutputs: NodeOutputMap = {};
  for (const [nodeId, outputs] of Object.entries(input.priorOutputs ?? {})) {
    nodeOutputs[nodeId] = { ...outputs };
  }
  const { taskId, controller } = input;

  const keepGoing = (activeNodeId: string | null) => {
    if (writeTaskProgress(taskId, nodeOutputs, activeNodeId)) return true;
    abortTaskRun(taskId);
    return false;
  };

  try {
    if (controller.signal.aborted) {
      settleTaskRun(taskId, {
        status: 'stopped',
        nodeOutputs,
        pausedNodeId: null,
        error: null,
      });
      return;
    }

    const result = await executeWorkflow({
      graph: input.graph,
      inputs: input.inputs,
      priorOutputs: input.priorOutputs,
      decisions: input.decisions,
      signal: controller.signal,
      onNodeStart: (nodeId) => {
        beginTaskRunNode(taskId, nodeId);
        keepGoing(nodeId);
      },
      onNodeEnd: (nodeId, outputs) => {
        nodeOutputs[nodeId] = outputs;
        clearTaskRunText(taskId);
        keepGoing(null);
      },
      runLlm: (llm) =>
        finishLlmText({
          ...llm,
          providerConfigs: input.providerConfigs,
          userLocation: input.userLocation,
          signal: controller.signal,
          onDelta: (delta) => noteTaskRunText(taskId, llm.nodeId, delta),
        }),
    });

    if (controller.signal.aborted) {
      settleTaskRun(taskId, {
        status: 'stopped',
        nodeOutputs,
        pausedNodeId: null,
        error: null,
      });
      return;
    }

    if (result.status === 'paused') {
      settleTaskRun(taskId, {
        status: 'paused',
        nodeOutputs: result.nodeOutputs,
        pausedNodeId: result.nodeId,
        error: null,
      });
      return;
    }

    settleTaskRun(taskId, {
      status: 'done',
      nodeOutputs: result.nodeOutputs,
      pausedNodeId: null,
      error: null,
    });
  } catch (err) {
    if (controller.signal.aborted || err instanceof WorkflowAbortedError) {
      settleTaskRun(taskId, {
        status: 'stopped',
        nodeOutputs,
        pausedNodeId: null,
        error: null,
      });
      return;
    }
    const message =
      err instanceof WorkflowExecutionError ? err.message : SERVICE_UNAVAILABLE_MESSAGE;
    if (!(err instanceof WorkflowExecutionError)) console.error('[ai-studio] run failed', err);
    settleTaskRun(taskId, {
      status: 'failed',
      nodeOutputs,
      pausedNodeId: null,
      error: message,
    });
  } finally {
    releaseTaskRun(taskId);
  }
}
