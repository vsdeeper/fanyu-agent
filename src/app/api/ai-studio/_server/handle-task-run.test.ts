import type BetterSqlite3 from 'better-sqlite3';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server/stop-on-signal', () => ({
  onProcessSignal: vi.fn(),
}));

const scheduled = vi.hoisted(() => [] as Array<() => Promise<void>>);
const runAiStudioTask = vi.hoisted(() => vi.fn(async () => {}));

vi.mock('next/server', () => ({
  after: (fn: () => Promise<void>) => {
    scheduled.push(fn);
  },
}));

vi.mock('./runner', () => ({
  runAiStudioTask,
}));

const holders = vi.hoisted(() => ({
  sqlite: null as unknown,
  db: null as unknown,
  dataDir: '',
}));

vi.mock('@/lib/db/client', async () => {
  const { createMemoryDb } = await import('../../../../../test/helpers/memory-db');
  if (!holders.sqlite) {
    const memory = createMemoryDb();
    holders.sqlite = memory.sqlite;
    holders.db = memory.db;
  }
  if (!holders.dataDir) {
    holders.dataDir = mkdtempSync(join(tmpdir(), 'fanyu-audio-fb-'));
  }
  return { getDb: () => holders.db, getDataDir: () => holders.dataDir };
});

import { expectFail, expectOk } from '../../../../../test/helpers/api';
import {
  AI_STUDIO_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
  AI_STUDIO_TASK_NOT_RUNNING_MESSAGE,
  AI_STUDIO_TASK_RUNNING_MESSAGE,
  AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
} from '@/app/api/ai-studio/_shared/constants';
import { ApiErrorCode } from '@/lib/server/api-response';
import {
  CONFIRM_CHOICE_REQUIRED_MESSAGE,
  CONFIRM_NO_CHOICES_MESSAGE,
  CONFIRM_NODE_CHANGED_MESSAGE,
  CONFIRM_TEXT_REQUIRED_MESSAGE,
  RUN_NOT_PAUSED_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import type { ConfirmMode, NodeOutputMap, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { releaseTaskRun, tryRegisterTaskRun } from './live';
import { handleResumeTaskRun, handleStartTaskRun, handleStopTaskRun } from './handle-task-run';
import { createStudio } from './studios';
import { beginTaskRun, createTask, getTask, settleTaskRun } from './tasks';
import { createWorkflow, updateWorkflow } from '@/app/api/workflow/_server/store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

const CREDENTIALS = [
  { provider: 'deepseek' as const, apiKey: 'k', baseUrl: 'https://example.test' },
];

const CHOICE_TEXT = [
  '方向',
  '```json',
  JSON.stringify({
    options: [
      { id: 'a', title: '甲', detail: '说明甲' },
      { id: 'b', title: '乙', detail: '说明乙' },
    ],
  }),
  '```',
].join('\n');

function confirmGraph(mode: ConfirmMode): WorkflowGraph {
  return {
    nodes: [
      {
        id: 'start',
        type: 'workflow',
        position: { x: 0, y: 0 },
        data: {
          kind: 'start',
          title: '开始',
          variables: [{ key: 'input', name: '主题', required: true }],
        },
      },
      {
        id: 'llm',
        type: 'workflow',
        position: { x: 1, y: 0 },
        data: {
          kind: 'llm',
          title: '大模型',
          provider: 'deepseek',
          modelId: 'm',
          systemPrompt: '',
          userPrompt: '{{start.input}}',
          useLocation: false,
          webSearch: false,
          wordCount: false,
        },
      },
      {
        id: 'confirm',
        type: 'workflow',
        position: { x: 2, y: 0 },
        data: { kind: 'confirm', title: '确认', mode },
      },
      {
        id: 'end',
        type: 'workflow',
        position: { x: 3, y: 0 },
        data: {
          kind: 'end',
          title: '结束',
          outputs: [{ name: 'result', sourceNodeId: 'llm', sourceField: 'text' }],
        },
      },
    ],
    edges: [
      { id: 'e-start-llm', source: 'start', target: 'llm' },
      { id: 'e-llm-confirm', source: 'llm', target: 'confirm' },
      { id: 'e-confirm-end', source: 'confirm', target: 'end' },
    ],
  };
}

function post(body: unknown): Request {
  return new Request('https://example.test/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function postRaw(body: string): Request {
  return new Request('https://example.test/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

function clearLiveRuns(): void {
  const g = globalThis as {
    __aiAgentAiStudioRuns?: { runs: Map<string, { controller: AbortController }> };
  };
  const runs = g.__aiAgentAiStudioRuns?.runs;
  if (!runs) return;
  for (const id of [...runs.keys()]) releaseTaskRun(id);
}

function seed(mode: ConfirmMode = 'text') {
  const created = createWorkflow(`试跑-${mode}`);
  const workflow = updateWorkflow(created.id, { graph: confirmGraph(mode) });
  const studio = createStudio('工作室', workflow.id);
  const task = createTask(studio.id, '任务');
  return { workflow, studio, task };
}

function pauseTask(taskId: string, nodeOutputs: NodeOutputMap, inputs: Record<string, string>) {
  expect(beginTaskRun(taskId, { inputs, nodeOutputs: {} })).toBe(true);
  expect(
    settleTaskRun(taskId, {
      status: 'paused',
      nodeOutputs,
      pausedNodeId: 'confirm',
      error: null,
    }),
  ).toBe(true);
}

async function flush(): Promise<void> {
  for (const run of scheduled) await run();
}

beforeEach(() => {
  clearLiveRuns();
  sqlite().exec(`
    DELETE FROM ai_studio_tasks;
    DELETE FROM ai_studios;
    DELETE FROM workflow_runs;
    DELETE FROM workflows;
  `);
  scheduled.length = 0;
  runAiStudioTask.mockClear();
});

describe('开始运行', () => {
  it('请求体无效时返回 400', async () => {
    const broken = await handleStartTaskRun('studio', 'task', postRaw('not-json'));
    expect(await expectFail(broken, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');

    const { studio, task } = seed();
    const badInputs = await handleStartTaskRun(
      studio.id,
      task.id,
      post({ inputs: { input: 1 }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(badInputs, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
  });

  it('供应商配置、工作室、任务或工作流不存在时返回对应错误', async () => {
    const missingStudio = await handleStartTaskRun(
      'missing',
      'task',
      post({ inputs: { input: '你好' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(missingStudio, ApiErrorCode.AI_STUDIO_NOT_FOUND, 404)).toBe(
      AI_STUDIO_NOT_FOUND_MESSAGE,
    );

    const { studio, task, workflow } = seed();
    const missingTask = await handleStartTaskRun(
      studio.id,
      'missing',
      post({ inputs: { input: '你好' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(missingTask, ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, 404)).toBe(
      AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
    );

    const other = createStudio('另一个', workflow.id);
    const wrongStudio = await handleStartTaskRun(
      other.id,
      task.id,
      post({ inputs: { input: '你好' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(wrongStudio, ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, 404)).toBe(
      AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
    );

    const badProvider = await handleStartTaskRun(
      studio.id,
      task.id,
      post({ inputs: { input: '你好' }, providerConfigs: 'bad' }),
    );
    expect(await expectFail(badProvider, ApiErrorCode.INVALID_PARAMS, 400)).toBe('供应商配置无效');

    sqlite().prepare('UPDATE workflows SET graph = ? WHERE id = ?').run('not-json', workflow.id);
    const missingWorkflow = await handleStartTaskRun(
      studio.id,
      task.id,
      post({ inputs: { input: '你好' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(missingWorkflow, ApiErrorCode.WORKFLOW_NOT_FOUND, 404)).toBe(
      AI_STUDIO_WORKFLOW_MISSING_MESSAGE,
    );
  });

  it('必填变量为空时不启动', async () => {
    const { studio, task } = seed();
    const res = await handleStartTaskRun(
      studio.id,
      task.id,
      post({ inputs: { input: '  ' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(res, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请填写主题');
    expect(getTask(task.id)?.status).toBe('idle');
    expect(scheduled).toHaveLength(0);
  });

  it('校验通过后登记后台运行，并只保留开始节点声明过的输入', async () => {
    const { studio, task } = seed();
    const res = await handleStartTaskRun(
      studio.id,
      task.id,
      post({
        inputs: { input: '你好', extra: '丢掉' },
        providerConfigs: CREDENTIALS,
        userLocation: { type: 'approximate', city: '杭州' },
      }),
    );
    expect(await expectOk(res)).toEqual({ id: task.id, status: 'running' });
    expect(getTask(task.id)).toMatchObject({
      status: 'running',
      inputs: { input: '你好' },
      nodeOutputs: {},
    });
    expect(scheduled).toHaveLength(1);
    await flush();
    expect(runAiStudioTask).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: task.id,
        inputs: { input: '你好' },
        priorOutputs: undefined,
        decisions: undefined,
        providerConfigs: CREDENTIALS,
        userLocation: { type: 'approximate', city: '杭州' },
      }),
    );
  });

  it('本进程已在跑时拒绝再次开始', async () => {
    const { studio, task } = seed();
    beginTaskRun(task.id, { nodeOutputs: {} });
    tryRegisterTaskRun(task.id);
    const res = await handleStartTaskRun(
      studio.id,
      task.id,
      post({ inputs: { input: '你好' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(res, ApiErrorCode.AI_STUDIO_TASK_RUNNING, 409)).toBe(
      AI_STUDIO_TASK_RUNNING_MESSAGE,
    );
    expect(scheduled).toHaveLength(0);
  });

  it('重启后留下的运行中任务可以重新开始', async () => {
    const { studio, task } = seed();
    beginTaskRun(task.id, { nodeOutputs: { llm: { text: '旧' } } });
    const res = await handleStartTaskRun(
      studio.id,
      task.id,
      post({ inputs: { input: '再来' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectOk(res)).toEqual({ id: task.id, status: 'running' });
    expect(getTask(task.id)).toMatchObject({
      status: 'running',
      inputs: { input: '再来' },
      error: null,
    });
    expect(scheduled).toHaveLength(1);
  });
});

describe('继续确认', () => {
  it('没停在确认节点时返回 400', async () => {
    const { studio, task } = seed();
    const invalid = await handleResumeTaskRun(
      studio.id,
      task.id,
      post({ confirm: { nodeId: 'confirm', text: 1 }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(invalid, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');

    const notPaused = await handleResumeTaskRun(
      studio.id,
      task.id,
      post({ confirm: { nodeId: 'confirm', text: '就这个' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(notPaused, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      RUN_NOT_PAUSED_MESSAGE,
    );
  });

  it('运行中不能继续', async () => {
    const { studio, task } = seed();
    beginTaskRun(task.id, { nodeOutputs: {} });
    tryRegisterTaskRun(task.id);
    const res = await handleResumeTaskRun(
      studio.id,
      task.id,
      post({ confirm: { nodeId: 'confirm', text: '就这个' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(res, ApiErrorCode.AI_STUDIO_TASK_RUNNING, 409)).toBe(
      AI_STUDIO_TASK_RUNNING_MESSAGE,
    );
  });

  it('确认节点变化、正文为空或没有可选项时拒绝', async () => {
    const textStudio = seed('text');
    pauseTask(textStudio.task.id, { llm: { text: '请看' } }, { input: '草稿' });
    const changed = await handleResumeTaskRun(
      textStudio.studio.id,
      textStudio.task.id,
      post({ confirm: { nodeId: 'missing', text: '就这个' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(changed, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      CONFIRM_NODE_CHANGED_MESSAGE,
    );
    const empty = await handleResumeTaskRun(
      textStudio.studio.id,
      textStudio.task.id,
      post({ confirm: { nodeId: 'confirm', text: '   ' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectFail(empty, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      CONFIRM_TEXT_REQUIRED_MESSAGE,
    );

    const choiceStudio = seed('choice');
    pauseTask(choiceStudio.task.id, { llm: { text: '只有正文' } }, { input: '草稿' });
    const noChoices = await handleResumeTaskRun(
      choiceStudio.studio.id,
      choiceStudio.task.id,
      post({
        confirm: { nodeId: 'confirm', text: '甲', optionId: 'a' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(noChoices, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      CONFIRM_NO_CHOICES_MESSAGE,
    );
  });

  it('正文确认从已完成的上游继续，不覆盖原来的输入草稿', async () => {
    const { studio, task } = seed('text');
    pauseTask(
      task.id,
      { start: { input: '已跑' }, llm: { text: '请看' }, confirm: { text: '旧' } },
      { input: '草稿' },
    );
    const res = await handleResumeTaskRun(
      studio.id,
      task.id,
      post({ confirm: { nodeId: 'confirm', text: '  就这个  ' }, providerConfigs: CREDENTIALS }),
    );
    expect(await expectOk(res)).toEqual({ id: task.id, status: 'running' });
    expect(getTask(task.id)).toMatchObject({
      status: 'running',
      inputs: { input: '草稿' },
      nodeOutputs: { start: { input: '已跑' }, llm: { text: '请看' } },
    });
    await flush();
    expect(runAiStudioTask).toHaveBeenCalledWith(
      expect.objectContaining({
        taskId: task.id,
        inputs: { input: '已跑' },
        priorOutputs: { start: { input: '已跑' }, llm: { text: '请看' } },
        decisions: { confirm: { text: '就这个' } },
      }),
    );
  });

  it('选项确认必须点中当前列表里的一项', async () => {
    const { studio, task } = seed('choice');
    pauseTask(
      task.id,
      {
        llm: {
          text: CHOICE_TEXT,
          optionsJson: JSON.stringify({
            options: [
              { id: 'a', title: '甲', detail: '说明甲' },
              { id: 'b', title: '乙', detail: '说明乙' },
            ],
          }),
        },
      },
      { input: '草稿' },
    );
    const missed = await handleResumeTaskRun(
      studio.id,
      task.id,
      post({
        confirm: { nodeId: 'confirm', text: '甲', optionId: 'missing' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(missed, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      CONFIRM_CHOICE_REQUIRED_MESSAGE,
    );

    const res = await handleResumeTaskRun(
      studio.id,
      task.id,
      post({
        confirm: { nodeId: 'confirm', text: '  用户改过  ', optionId: 'a' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectOk(res)).toEqual({ id: task.id, status: 'running' });
    await flush();
    expect(runAiStudioTask).toHaveBeenCalledWith(
      expect.objectContaining({
        decisions: { confirm: { text: '用户改过' } },
      }),
    );
  });
});

describe('停止运行', () => {
  it('没在跑时返回 409', () => {
    const { studio, task } = seed();
    const res = handleStopTaskRun(studio.id, task.id);
    return expectFail(res, ApiErrorCode.AI_STUDIO_TASK_RUNNING, 409).then((message) => {
      expect(message).toBe(AI_STUDIO_TASK_NOT_RUNNING_MESSAGE);
    });
  });

  it('停止运行中的任务并中止本进程的请求', async () => {
    const { studio, task } = seed();
    beginTaskRun(task.id, { nodeOutputs: { llm: { text: '半' } } });
    const controller = tryRegisterTaskRun(task.id);
    const res = handleStopTaskRun(studio.id, task.id);
    expect(await expectOk(res)).toEqual({ id: task.id, status: 'stopped' });
    expect(controller?.signal.aborted).toBe(true);
    expect(getTask(task.id)).toMatchObject({
      status: 'stopped',
      activeNodeId: null,
      nodeOutputs: { llm: { text: '半' } },
    });
  });

  it('工作室或任务不存在时返回 404', async () => {
    const missingStudio = handleStopTaskRun('missing', 'task');
    expect(await expectFail(missingStudio, ApiErrorCode.AI_STUDIO_NOT_FOUND, 404)).toBe(
      AI_STUDIO_NOT_FOUND_MESSAGE,
    );
    const { studio } = seed();
    const missingTask = handleStopTaskRun(studio.id, 'missing');
    expect(await expectFail(missingTask, ApiErrorCode.AI_STUDIO_TASK_NOT_FOUND, 404)).toBe(
      AI_STUDIO_TASK_NOT_FOUND_MESSAGE,
    );
  });
});
