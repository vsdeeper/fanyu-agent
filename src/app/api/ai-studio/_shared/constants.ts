import type { AiStudioTaskStatus } from './types';

export const AI_STUDIO_NOT_FOUND_MESSAGE = 'AI 工作室不存在';
export const AI_STUDIO_TASK_NOT_FOUND_MESSAGE = '任务不存在';
export const AI_STUDIO_TASK_RUNNING_MESSAGE = '任务正在运行';
export const AI_STUDIO_TASK_NOT_RUNNING_MESSAGE = '任务没有在运行';
export const AI_STUDIO_INTERRUPTED_MESSAGE = '运行已中断，请重新开始';
export const AI_STUDIO_WORKFLOW_MISSING_MESSAGE = '绑定的工作流不存在';

export const AI_STUDIO_TASK_STATUS_LABEL: Record<AiStudioTaskStatus, string> = {
  idle: '未运行',
  running: '运行中',
  paused: '待确认',
  done: '已完成',
  stopped: '已停止',
  failed: '失败',
};
