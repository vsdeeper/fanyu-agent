import 'server-only';

import { onProcessSignal } from '@/lib/server/stop-on-signal';

type LiveRun = {
  controller: AbortController;
  activeNodeId: string | null;
  activeText: string;
};

type LiveRegistry = {
  runs: Map<string, LiveRun>;
  shutdownInstalled: boolean;
};

type RegistryGlobal = { __aiAgentAiStudioRuns?: LiveRegistry };

function registry(): LiveRegistry {
  const g = globalThis as unknown as RegistryGlobal;
  g.__aiAgentAiStudioRuns ??= { runs: new Map(), shutdownInstalled: false };
  return g.__aiAgentAiStudioRuns;
}

function installShutdown(): void {
  const current = registry();
  if (current.shutdownInstalled) return;
  current.shutdownInstalled = true;
  onProcessSignal(() => {
    abortAllAiStudioRuns();
  });
}

/** 登记这次后台运行。已经在跑时返回 null，避免同一任务开两轮。 */
export function tryRegisterTaskRun(taskId: string): AbortController | null {
  installShutdown();
  const runs = registry().runs;
  if (runs.has(taskId)) return null;
  const controller = new AbortController();
  runs.set(taskId, { controller, activeNodeId: null, activeText: '' });
  return controller;
}

/** 这次运行是否仍由本进程执行。库里 running 但这里没有，就是重启后的孤儿。 */
export function isTaskRunRegistered(taskId: string): boolean {
  return registry().runs.has(taskId);
}

/** 当前节点换了就清掉上一段正文，再追加新的增量。 */
export function noteTaskRunText(taskId: string, nodeId: string, delta: string): void {
  const live = registry().runs.get(taskId);
  if (!live || live.controller.signal.aborted) return;
  if (live.activeNodeId !== nodeId) {
    live.activeNodeId = nodeId;
    live.activeText = '';
  }
  live.activeText += delta;
}

/** 节点开始时清掉上一个节点残留的正文。 */
export function beginTaskRunNode(taskId: string, nodeId: string): void {
  const live = registry().runs.get(taskId);
  if (!live) return;
  live.activeNodeId = nodeId;
  live.activeText = '';
}

/** 节点已经落库，内存里的半截正文不再展示。 */
export function clearTaskRunText(taskId: string): void {
  const live = registry().runs.get(taskId);
  if (!live) return;
  live.activeNodeId = null;
  live.activeText = '';
}

/** 读进行中的正文。没有登记时返回空。 */
export function readTaskRunText(taskId: string): { nodeId: string | null; text: string } {
  const live = registry().runs.get(taskId);
  if (!live) return { nodeId: null, text: '' };
  return { nodeId: live.activeNodeId, text: live.activeText };
}

/** 中止这一任务的后台运行。没在本进程跑时返回 false。 */
export function abortTaskRun(taskId: string): boolean {
  const live = registry().runs.get(taskId);
  if (!live) return false;
  if (!live.controller.signal.aborted) live.controller.abort();
  return true;
}

/** 运行结束或任务被删后解除登记。 */
export function releaseTaskRun(taskId: string): void {
  registry().runs.delete(taskId);
}

/** 中止本进程里全部 AI 工作室运行。 */
export function abortAllAiStudioRuns(): void {
  for (const live of registry().runs.values()) {
    if (!live.controller.signal.aborted) live.controller.abort();
  }
}
