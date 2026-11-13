import type BetterSqlite3 from 'better-sqlite3';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server/stop-on-signal', () => ({
  onProcessSignal: vi.fn(),
}));

const executeWorkflow = vi.hoisted(() => vi.fn());
const runWorkflowLlm = vi.hoisted(() => vi.fn());

vi.mock('@/app/api/workflow/_shared/execute', async () => {
  const actual = await vi.importActual<typeof import('@/app/api/workflow/_shared/execute')>(
    '@/app/api/workflow/_shared/execute',
  );
  return { ...actual, executeWorkflow };
});

vi.mock('@/app/api/workflow/_server/run-llm', () => ({
  runWorkflowLlm,
}));

const holders = vi.hoisted(() => ({
  sqlite: null as unknown,
  db: null as unknown,
}));

vi.mock('@/lib/db/client', async () => {
  const { createMemoryDb } = await import('../../../../../test/helpers/memory-db');
  if (!holders.sqlite) {
    const memory = createMemoryDb();
    holders.sqlite = memory.sqlite;
    holders.db = memory.db;
  }
  return { getDb: () => holders.db };
});

import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { createDefaultGraph } from '@/app/api/workflow/_shared/default-graph';
import { WorkflowAbortedError, WorkflowExecutionError } from '@/app/api/workflow/_shared/execute';
import type { NodeOutputMap } from '@/app/api/workflow/_shared/types';
import { CHOICE_REPAIR_INSTRUCTIONS } from './constants';
import { releaseTaskRun } from './live';
import { runAiStudioTask } from './runner';
import { createStudio } from './studios';
import { beginTaskRun, createTask, getTask, stopTaskRun } from './tasks';
import { createWorkflow } from '@/app/api/workflow/_server/store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

const CREDENTIALS = [
  { provider: 'deepseek' as const, apiKey: 'k', baseUrl: 'https://example.test' },
];

function clearLiveRuns(): void {
  const g = globalThis as {
    __aiAgentAiStudioRuns?: { runs: Map<string, { controller: AbortController }> };
  };
  const runs = g.__aiAgentAiStudioRuns?.runs;
  if (!runs) return;
  for (const id of [...runs.keys()]) releaseTaskRun(id);
}

function clearRows(): void {
  sqlite().exec(`
    DELETE FROM ai_studio_tasks;
    DELETE FROM ai_studios;
    DELETE FROM workflow_runs;
    DELETE FROM workflows;
  `);
}

let seedSeq = 0;

function seedRunning(nodeOutputs: NodeOutputMap = {}): string {
  seedSeq += 1;
  const workflow = createWorkflow(`运行流${seedSeq}`);
  const studio = createStudio('工作室', workflow.id);
  const task = createTask(studio.id, '任务');
  beginTaskRun(task.id, { nodeOutputs });
  return task.id;
}

async function run(
  taskId: string,
  controller = new AbortController(),
  priorOutputs?: NodeOutputMap,
) {
  await runAiStudioTask({
    taskId,
    graph: createDefaultGraph(),
    inputs: { input: '你好' },
    priorOutputs,
    providerConfigs: CREDENTIALS,
    controller,
  });
}

beforeEach(() => {
  clearLiveRuns();
  clearRows();
  executeWorkflow.mockReset();
  runWorkflowLlm.mockReset();
});

describe('runAiStudioTask 结算', () => {
  it('控制器已经中止时直接记为停止，不再执行', async () => {
    const taskId = seedRunning({ start: { input: '旧' } });
    const controller = new AbortController();
    controller.abort();

    await run(taskId, controller, { start: { input: '旧' } });

    expect(executeWorkflow).not.toHaveBeenCalled();
    expect(getTask(taskId)).toMatchObject({
      status: 'stopped',
      pausedNodeId: null,
      error: null,
      nodeOutputs: { start: { input: '旧' } },
    });
  });

  it('执行被中止时记为停止', async () => {
    const taskId = seedRunning({ start: { input: '旧' } });
    executeWorkflow.mockRejectedValue(new WorkflowAbortedError());

    await run(taskId, new AbortController(), { start: { input: '旧' } });

    expect(getTask(taskId)).toMatchObject({
      status: 'stopped',
      error: null,
      nodeOutputs: { start: { input: '旧' } },
    });
  });

  it('执行返回暂停时写成待确认', async () => {
    const taskId = seedRunning();
    executeWorkflow.mockResolvedValue({
      status: 'paused',
      nodeId: 'confirm',
      mode: 'text',
      preview: '看这里',
      nodeOutputs: { llm: { text: '看这里' } },
    });

    await run(taskId, new AbortController(), { start: { input: '旧' } });

    expect(getTask(taskId)).toMatchObject({
      status: 'paused',
      pausedNodeId: 'confirm',
      error: null,
      activeNodeId: null,
      nodeOutputs: { llm: { text: '看这里' } },
    });
  });

  it('执行返回完成时写成已完成', async () => {
    const taskId = seedRunning();
    executeWorkflow.mockResolvedValue({
      status: 'done',
      outputs: { result: '好' },
      nodeOutputs: { end: { result: '好' } },
    });

    await run(taskId);

    expect(getTask(taskId)).toMatchObject({
      status: 'done',
      pausedNodeId: null,
      error: null,
      nodeOutputs: { end: { result: '好' } },
    });
  });

  it('执行错误保留原因，其它异常使用服务不可用文案', async () => {
    const failed = seedRunning();
    executeWorkflow.mockRejectedValue(new WorkflowExecutionError('请填写模型'));
    await run(failed, new AbortController(), { start: { input: '已有' } });
    expect(getTask(failed)).toMatchObject({
      status: 'failed',
      error: '请填写模型',
      nodeOutputs: { start: { input: '已有' } },
    });

    const unknown = seedRunning();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    executeWorkflow.mockRejectedValue(new Error('socket'));
    await run(unknown, new AbortController(), { start: { input: '已有' } });
    expect(getTask(unknown)).toMatchObject({
      status: 'failed',
      error: SERVICE_UNAVAILABLE_MESSAGE,
      nodeOutputs: { start: { input: '已有' } },
    });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('停止已经落库后，暂停结算不会把它改回去', async () => {
    const taskId = seedRunning({ start: { input: '留' } });
    executeWorkflow.mockImplementation(async () => {
      stopTaskRun(taskId);
      return {
        status: 'paused',
        nodeId: 'confirm',
        mode: 'text',
        preview: '',
        nodeOutputs: { llm: { text: '不该写上' } },
      };
    });

    await run(taskId);

    expect(getTask(taskId)).toMatchObject({
      status: 'stopped',
      pausedNodeId: null,
      nodeOutputs: { start: { input: '留' } },
    });
  });
});

describe('选项补要', () => {
  const system = '正文结束后用 options 给出可点选项';
  const repair = ['```json', '{"options":[{"id":"1","title":"甲","detail":"细节"}]}', '```'].join(
    '\n',
  );

  async function runLlm(taskId: string): Promise<void> {
    executeWorkflow.mockImplementation(
      async (options: {
        runLlm: (llm: {
          nodeId: string;
          provider: 'deepseek';
          modelId: string;
          system: string;
          user: string;
          useLocation: boolean;
          webSearch: boolean;
        }) => Promise<string>;
      }) => {
        const text = await options.runLlm({
          nodeId: 'llm',
          provider: 'deepseek',
          modelId: 'm',
          system,
          user: '问题',
          useLocation: true,
          webSearch: true,
        });
        return { status: 'done', outputs: { result: text }, nodeOutputs: { llm: { text } } };
      },
    );
    await run(taskId);
  }

  it('正文里已经有选项时不再补要', async () => {
    const taskId = seedRunning();
    runWorkflowLlm.mockResolvedValue(repair);
    await runLlm(taskId);
    expect(runWorkflowLlm).toHaveBeenCalledTimes(1);
    expect(getTask(taskId)?.nodeOutputs.llm?.text).toBe(repair);
  });

  it('缺少选项时再要一次 JSON，并接在原文后面', async () => {
    const taskId = seedRunning();
    const article = '这是调研正文';
    runWorkflowLlm.mockResolvedValueOnce(article).mockResolvedValueOnce(repair);
    await runLlm(taskId);

    expect(runWorkflowLlm).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        system: CHOICE_REPAIR_INSTRUCTIONS,
        user: article,
        useLocation: false,
        webSearch: false,
      }),
    );
    expect(getTask(taskId)?.nodeOutputs.llm?.text).toBe(`${article}\n\n${repair}`);
    expect(getTask(taskId)?.status).toBe('done');
  });

  it('补要失败时保留原文', async () => {
    const taskId = seedRunning();
    runWorkflowLlm.mockResolvedValueOnce('仅正文').mockRejectedValueOnce(new Error('超时'));
    await runLlm(taskId);
    expect(getTask(taskId)?.nodeOutputs.llm?.text).toBe('仅正文');
    expect(getTask(taskId)?.status).toBe('done');
  });

  it('补要结果仍然没有选项时保留原文', async () => {
    const taskId = seedRunning();
    runWorkflowLlm.mockResolvedValueOnce('仅正文').mockResolvedValueOnce('没有 json');
    await runLlm(taskId);
    expect(runWorkflowLlm).toHaveBeenCalledTimes(2);
    expect(getTask(taskId)?.nodeOutputs.llm?.text).toBe('仅正文');
  });
});
