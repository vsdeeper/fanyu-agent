import 'server-only';

import type { AiStudioTaskDetail } from '@/app/api/ai-studio/_shared/types';
import type { WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { readTaskPause } from './decision';
import { readTaskRunText } from './live';
import type { AiStudioTaskRecord } from './tasks';

/** 把任务行和当前进程里的半截正文合成使用页要的详情。 */
export function toTaskDetail(task: AiStudioTaskRecord, graph: WorkflowGraph): AiStudioTaskDetail {
  const live = task.status === 'running' ? readTaskRunText(task.id) : { nodeId: null, text: '' };
  const activeNodeId = task.status === 'running' ? (live.nodeId ?? task.activeNodeId) : null;
  return {
    id: task.id,
    studioId: task.studioId,
    name: task.name,
    status: task.status,
    inputs: task.inputs,
    nodeOutputs: task.nodeOutputs,
    pausedNodeId: task.pausedNodeId,
    activeNodeId,
    activeText: live.nodeId && live.nodeId === activeNodeId ? live.text : '',
    error: task.error,
    paused: readTaskPause(graph, task),
    graph,
    updatedAt: task.updatedAt,
  };
}
