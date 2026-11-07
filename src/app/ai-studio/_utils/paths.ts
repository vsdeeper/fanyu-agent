import { AI_STUDIO_PATH } from '@/components/AppLayout/constants';

/** 某个 AI 工作室的任务列表。 */
export function aiStudioTasksPath(studioId: string): string {
  return `${AI_STUDIO_PATH}/${studioId}`;
}

/** 某次任务的使用页。 */
export function aiStudioTaskPath(studioId: string, taskId: string): string {
  return `${AI_STUDIO_PATH}/${studioId}/${taskId}`;
}
