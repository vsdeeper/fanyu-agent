import type { WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import type { ConfirmMode, NodeOutputMap, WorkflowGraph } from '@/app/api/workflow/_shared/types';

/** 任务运行状态。running 时离开页面也不会停。 */
export type AiStudioTaskStatus = 'idle' | 'running' | 'paused' | 'done' | 'stopped' | 'failed';

export type AiStudioListItem = {
  id: string;
  name: string;
  workflowId: string;
  workflowName: string;
  createdAt: string;
  updatedAt: string;
};

export type AiStudioTaskListItem = {
  id: string;
  name: string;
  status: AiStudioTaskStatus;
  updatedAt: string;
};

export type AiStudioTaskList = {
  studio: {
    id: string;
    name: string;
    workflowId: string;
    workflowName: string;
  };
  items: AiStudioTaskListItem[];
};

/** 停在确认节点时，回到使用页要原样画出的那张卡。 */
export type AiStudioPause = {
  nodeId: string;
  mode: ConfirmMode;
  preview: string;
  choices: WorkflowChoice[];
};

/** 使用页一次取齐：开始节点输入、图、已完成产出和当前节点。 */
export type AiStudioTaskDetail = {
  id: string;
  studioId: string;
  name: string;
  status: AiStudioTaskStatus;
  inputs: Record<string, string>;
  nodeOutputs: NodeOutputMap;
  pausedNodeId: string | null;
  activeNodeId: string | null;
  /** 当前节点已写出、尚未落库的正文。进程里没有这次运行时为空。 */
  activeText: string;
  error: string | null;
  paused: AiStudioPause | null;
  graph: WorkflowGraph;
  updatedAt: string;
};
