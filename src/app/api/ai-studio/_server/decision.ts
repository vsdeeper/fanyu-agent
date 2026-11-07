import 'server-only';

import {
  parseWorkflowChoices,
  readIncomingChoiceText,
  readIncomingText,
} from '@/app/api/workflow/_shared/choices';
import {
  CONFIRM_CHOICE_REQUIRED_MESSAGE,
  CONFIRM_NODE_CHANGED_MESSAGE,
  CONFIRM_NO_CHOICES_MESSAGE,
  CONFIRM_TEXT_REQUIRED_MESSAGE,
  RUN_NOT_PAUSED_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import type { NodeOutputMap, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import type { AiStudioTaskStatus } from '@/app/api/ai-studio/_shared/types';

/**
 * 核对这次继续对应的确认节点，并得到要写入下游的正文。
 * 选择模式必须点中当前列表里的一项。已经选过的确认可以重选，执行层会从该节点重跑下游。
 */
export function resolveStudioDecision(
  graph: WorkflowGraph,
  task: { status: AiStudioTaskStatus; pausedNodeId: string | null; nodeOutputs: NodeOutputMap },
  confirm: { nodeId: string; text: string; optionId?: string },
): { ok: true; text: string } | { ok: false; message: string } {
  const node = graph.nodes.find((item) => item.id === confirm.nodeId);
  if (!node || node.data.kind !== 'confirm') {
    return { ok: false, message: CONFIRM_NODE_CHANGED_MESSAGE };
  }
  const continuable =
    task.status === 'paused' || task.status === 'done' || task.status === 'stopped';
  const atPause = task.status === 'paused' && task.pausedNodeId === node.id;
  const revisited = continuable && Boolean(task.nodeOutputs[node.id]);
  if (!atPause && !revisited) {
    return { ok: false, message: RUN_NOT_PAUSED_MESSAGE };
  }

  const text = confirm.text.trim();
  if (node.data.mode === 'text') {
    if (!text) return { ok: false, message: CONFIRM_TEXT_REQUIRED_MESSAGE };
    return { ok: true, text };
  }

  const choices = parseWorkflowChoices(readIncomingChoiceText(graph, node.id, task.nodeOutputs));
  if (choices.length === 0) return { ok: false, message: CONFIRM_NO_CHOICES_MESSAGE };
  const match = choices.find((item) => item.id === confirm.optionId);
  if (!match) return { ok: false, message: CONFIRM_CHOICE_REQUIRED_MESSAGE };
  if (!text) return { ok: false, message: CONFIRM_TEXT_REQUIRED_MESSAGE };
  return { ok: true, text };
}

/** 确认节点还在时，按上游正文重算预览和选项。 */
export function readTaskPause(
  graph: WorkflowGraph,
  task: { status: AiStudioTaskStatus; pausedNodeId: string | null; nodeOutputs: NodeOutputMap },
) {
  if (task.status !== 'paused' || !task.pausedNodeId) return null;
  const node = graph.nodes.find((item) => item.id === task.pausedNodeId);
  if (!node || node.data.kind !== 'confirm') return null;
  const preview = readIncomingText(graph, node.id, task.nodeOutputs);
  return {
    nodeId: node.id,
    mode: node.data.mode,
    preview,
    choices:
      node.data.mode === 'choice'
        ? parseWorkflowChoices(readIncomingChoiceText(graph, node.id, task.nodeOutputs))
        : [],
  };
}
