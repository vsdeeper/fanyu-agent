import type BetterSqlite3 from 'better-sqlite3';
import { existsSync, mkdtempSync, writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const executeWorkflow = vi.hoisted(() => vi.fn());

vi.mock('../_shared/execute', async () => {
  const actual = await vi.importActual<typeof import('../_shared/execute')>('../_shared/execute');
  return { ...actual, executeWorkflow };
});

vi.mock('./run-llm', () => ({
  runWorkflowLlm: vi.fn(async () => ({ text: '模型正文', sources: [], choices: [] })),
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
  return { getDb: () => holders.db, getDataDir: () => holders.dataDir };
});

import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { ApiErrorCode } from '@/lib/server/api-response';
import {
  CONFIRM_NO_CHOICES_MESSAGE,
  GRAPH_INVALID_MESSAGE,
  GRAPH_NAME_MESSAGE,
  RUN_NOT_FOUND_MESSAGE,
  RUN_NOT_PAUSED_MESSAGE,
  WORKFLOW_BOUND_MESSAGE,
  WORKFLOW_NAME_CONFLICT_MESSAGE,
  WORKFLOW_NOT_FOUND_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import { WorkflowExecutionError } from '../_shared/execute';
import type { ConfirmMode, WorkflowGraph } from '@/app/api/workflow/_shared/types';
import { handleGetLatestRun, handleRunWorkflow } from './handle-run';
import { createWorkflowRun, getLatestWorkflowRun, getWorkflowRun } from './runs';
import { createWorkflow, updateWorkflow } from './store';

const sqlite = () => holders.sqlite as BetterSqlite3.Database;

const CREDENTIALS = [
  { provider: 'deepseek' as const, apiKey: 'k', baseUrl: 'https://example.test' },
];

const CHOICE_TEXT = [
  '方向',
  '```json',
  JSON.stringify({
    options: [{ id: 'a', title: '甲', detail: '说明甲' }],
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
  return new Request('https://example.test/workflow/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function postRaw(body: string): Request {
  return new Request('https://example.test/workflow/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

function bind(workflowId: string): void {
  const now = '2020-01-01T00:00:00.000Z';
  sqlite()
    .prepare(
      'INSERT INTO ai_studios (id, name, workflow_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(`studio-${workflowId}`, '工作室', workflowId, now, now);
}

function saveConfirm(name: string, mode: ConfirmMode) {
  const created = createWorkflow(name);
  return updateWorkflow(created.id, { graph: confirmGraph(mode) });
}

async function readSse(res: Response): Promise<string> {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toContain('text/event-stream');
  return res.text();
}

beforeEach(() => {
  holders.dataDir = mkdtempSync(join(tmpdir(), 'fanyu-run-'));
  sqlite().exec('DELETE FROM ai_studios; DELETE FROM workflow_runs; DELETE FROM workflows;');
  executeWorkflow.mockReset();
  executeWorkflow.mockResolvedValue({
    status: 'done',
    outputs: { result: '好' },
    nodeOutputs: { end: { result: '好' } },
  });
});

describe('最近一次运行', () => {
  it('工作流不存在时返回 404，没有有效运行时 data 为 null', async () => {
    expect(
      await expectFail(handleGetLatestRun('missing'), ApiErrorCode.WORKFLOW_NOT_FOUND, 404),
    ).toBe(WORKFLOW_NOT_FOUND_MESSAGE);
    const workflow = saveConfirm('预览', 'text');
    expect(await expectOk(handleGetLatestRun(workflow.id))).toBeNull();
  });

  it('暂停记录按上游正文重算预览和选项，被顶掉的暂停不再返回', async () => {
    const workflow = saveConfirm('预览', 'choice');
    const paused = createWorkflowRun({
      workflowId: workflow.id,
      status: 'paused',
      inputs: { input: '你好' },
      nodeOutputs: {
        llm: {
          text: CHOICE_TEXT,
          optionsJson: JSON.stringify({
            options: [{ id: 'a', title: '甲', detail: '说明甲' }],
          }),
        },
      },
      pausedNodeId: 'confirm',
    });
    const view = await expectOk<{
      id: string;
      status: string;
      paused: { mode: string; preview: string; choices: { id: string }[] } | null;
    }>(handleGetLatestRun(workflow.id));
    expect(view).toMatchObject({ id: paused.id, status: 'paused' });
    expect(view?.paused).toMatchObject({ mode: 'choice', preview: CHOICE_TEXT });
    expect(view?.paused?.choices.map((item) => item.id)).toEqual(['a']);

    sqlite()
      .prepare('UPDATE workflow_runs SET status = ?, paused_node_id = NULL WHERE id = ?')
      .run('abandoned', paused.id);
    expect(await expectOk(handleGetLatestRun(workflow.id))).toBeNull();
  });
});

describe('试跑', () => {
  it('请求体、供应商、名称或图无效时返回 400', async () => {
    const broken = await handleRunWorkflow('missing', postRaw('not-json'));
    expect(await expectFail(broken, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');

    const badProvider = await handleRunWorkflow('missing', post({ providerConfigs: 'bad' }));
    expect(await expectFail(badProvider, ApiErrorCode.INVALID_PARAMS, 400)).toBe('供应商配置无效');

    const workflow = createWorkflow('试跑');
    const unnamed = await handleRunWorkflow(
      workflow.id,
      post({
        name: '  ',
        graph: workflow.graph,
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(unnamed, ApiErrorCode.INVALID_PARAMS, 400)).toBe(GRAPH_NAME_MESSAGE);

    const badGraph = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: { nodes: [] },
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(badGraph, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      GRAPH_INVALID_MESSAGE,
    );
    expect(executeWorkflow).not.toHaveBeenCalled();
  });

  it('工作流不存在、名称冲突或仍被绑定时返回对应错误', async () => {
    const missing = await handleRunWorkflow(
      'missing',
      post({
        name: '甲',
        graph: confirmGraph('text'),
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(missing, ApiErrorCode.WORKFLOW_NOT_FOUND, 404)).toBe(
      WORKFLOW_NOT_FOUND_MESSAGE,
    );

    const taken = createWorkflow('甲');
    const other = createWorkflow('乙');
    const conflict = await handleRunWorkflow(
      other.id,
      post({
        name: taken.name,
        graph: other.graph,
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(conflict, ApiErrorCode.WORKFLOW_NAME_CONFLICT, 409)).toBe(
      WORKFLOW_NAME_CONFLICT_MESSAGE,
    );

    bind(other.id);
    const bound = await handleRunWorkflow(
      other.id,
      post({
        name: '改绑之后的名字',
        graph: other.graph,
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(bound, ApiErrorCode.WORKFLOW_BOUND, 409)).toBe(WORKFLOW_BOUND_MESSAGE);
  });

  it('输入无效时不顶掉已有暂停', async () => {
    const workflow = createWorkflow('试跑');
    const paused = createWorkflowRun({
      workflowId: workflow.id,
      status: 'paused',
      inputs: { input: '你好' },
      nodeOutputs: {},
      pausedNodeId: 'confirm',
    });
    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        inputs: ['bad'],
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(res, ApiErrorCode.INVALID_PARAMS, 400)).toBe('请求体无效');
    expect(getWorkflowRun(paused.id)?.status).toBe('paused');
    expect(executeWorkflow).not.toHaveBeenCalled();
  });

  it('试跑返回 SSE，并覆盖上一次运行', async () => {
    const workflow = createWorkflow('试跑');
    bind(workflow.id);
    const paused = createWorkflowRun({
      workflowId: workflow.id,
      status: 'paused',
      inputs: { input: '旧' },
      nodeOutputs: {},
      pausedNodeId: 'confirm',
    });
    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    const raw = await readSse(res);
    expect(raw).toContain('event: done');
    expect(getWorkflowRun(paused.id)).toBeNull();
    expect(getLatestWorkflowRun(workflow.id)).toMatchObject({ status: 'done' });
    expect(executeWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({ inputs: { input: '你好' }, decisions: undefined }),
    );
  });

  it('重新运行会删掉旧朗读文件', async () => {
    const workflow = createWorkflow('覆盖音频');
    const audioDir = join(holders.dataDir, 'workflow', 'audio');
    mkdirSync(audioDir, { recursive: true });
    writeFileSync(join(audioDir, 'old-audio.wav'), Buffer.from([1, 2, 3]));
    createWorkflowRun({
      workflowId: workflow.id,
      status: 'done',
      inputs: { input: '旧' },
      nodeOutputs: {
        read: { url: '/api/workflow/audio/old-audio', voiceId: 'v' },
        end: { 成片: '/api/workflow/audio/old-audio' },
      },
      pausedNodeId: null,
    });

    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        inputs: { input: '新' },
        providerConfigs: CREDENTIALS,
      }),
    );
    await readSse(res);
    expect(existsSync(join(audioDir, 'old-audio.wav'))).toBe(false);
    expect(getLatestWorkflowRun(workflow.id)).toMatchObject({ status: 'done' });
  });

  it('执行停在确认节点时发出 paused', async () => {
    const workflow = createWorkflow('试跑暂停');
    executeWorkflow.mockResolvedValue({
      status: 'paused',
      nodeId: 'confirm',
      mode: 'text',
      preview: '请确认',
      nodeOutputs: { llm: { text: '请确认' } },
    });
    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        inputs: { input: '你好' },
        providerConfigs: CREDENTIALS,
      }),
    );
    const raw = await readSse(res);
    expect(raw).toContain('event: paused');
    expect(raw).toContain('"nodeId":"confirm"');
    expect(getLatestWorkflowRun(workflow.id)).toMatchObject({
      status: 'paused',
      pausedNodeId: 'confirm',
    });
  });
});

describe('继续确认', () => {
  it('运行记录不存在、未暂停或没有可选项时返回信封错误', async () => {
    const workflow = saveConfirm('继续', 'text');
    const missingRun = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        runId: 'missing',
        confirm: { nodeId: 'confirm', text: '就这个' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(missingRun, ApiErrorCode.WORKFLOW_NOT_FOUND, 404)).toBe(
      RUN_NOT_FOUND_MESSAGE,
    );

    const done = createWorkflowRun({
      workflowId: workflow.id,
      status: 'done',
      inputs: { input: '你好' },
      nodeOutputs: { llm: { text: '正文' } },
      pausedNodeId: null,
    });
    const finished = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        runId: done.id,
        confirm: { nodeId: 'confirm', text: '就这个' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(finished, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      RUN_NOT_PAUSED_MESSAGE,
    );

    const choice = saveConfirm('选项', 'choice');
    const paused = createWorkflowRun({
      workflowId: choice.id,
      status: 'paused',
      inputs: { input: '你好' },
      nodeOutputs: { llm: { text: '只有正文' } },
      pausedNodeId: 'confirm',
    });
    const noChoices = await handleRunWorkflow(
      choice.id,
      post({
        name: choice.name,
        graph: choice.graph,
        runId: paused.id,
        confirm: { nodeId: 'confirm', text: '甲', optionId: 'a' },
        providerConfigs: CREDENTIALS,
      }),
    );
    expect(await expectFail(noChoices, ApiErrorCode.INVALID_PARAMS, 400)).toBe(
      CONFIRM_NO_CHOICES_MESSAGE,
    );
    expect(executeWorkflow).not.toHaveBeenCalled();
  });

  it('从确认节点继续时返回 SSE，并把决定交给执行图', async () => {
    const workflow = saveConfirm('继续', 'text');
    const run = createWorkflowRun({
      workflowId: workflow.id,
      status: 'paused',
      inputs: { input: '已跑' },
      nodeOutputs: { start: { input: '已跑' }, llm: { text: '请看' } },
      pausedNodeId: 'confirm',
    });
    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        runId: run.id,
        confirm: { nodeId: 'confirm', text: '  就这个  ' },
        providerConfigs: CREDENTIALS,
      }),
    );
    const raw = await readSse(res);
    expect(raw).toContain('event: done');
    expect(raw).toContain(`"runId":"${run.id}"`);
    expect(getWorkflowRun(run.id)?.status).toBe('done');
    expect(executeWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({
        inputs: { input: '已跑' },
        decisions: { confirm: { text: '就这个' } },
        priorOutputs: { start: { input: '已跑' }, llm: { text: '请看' } },
      }),
    );
  });

  it('从确认点续跑时只删将被重算节点的朗读文件', async () => {
    const workflow = saveConfirm('续跑清音频', 'text');
    const audioDir = join(holders.dataDir, 'workflow', 'audio');
    mkdirSync(audioDir, { recursive: true });
    writeFileSync(join(audioDir, 'keep-audio.wav'), Buffer.from([1]));
    writeFileSync(join(audioDir, 'drop-audio.wav'), Buffer.from([2]));
    // 图是 start → llm → confirm → end；end 在确认点可达范围内，续跑应丢掉其音频。
    const run = createWorkflowRun({
      workflowId: workflow.id,
      status: 'paused',
      inputs: { input: '已跑' },
      nodeOutputs: {
        start: { input: '已跑' },
        llm: { text: '请看', url: '/api/workflow/audio/keep-audio' },
        end: { 成片: '/api/workflow/audio/drop-audio' },
      },
      pausedNodeId: 'confirm',
    });
    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        runId: run.id,
        confirm: { nodeId: 'confirm', text: '就这个' },
        providerConfigs: CREDENTIALS,
      }),
    );
    await readSse(res);
    expect(existsSync(join(audioDir, 'keep-audio.wav'))).toBe(true);
    expect(existsSync(join(audioDir, 'drop-audio.wav'))).toBe(false);
  });

  it('继续执行失败时把这次运行记成失败，并在 SSE 里返回原因', async () => {
    const workflow = saveConfirm('失败', 'text');
    const run = createWorkflowRun({
      workflowId: workflow.id,
      status: 'paused',
      inputs: { input: '已跑' },
      nodeOutputs: { llm: { text: '请看' } },
      pausedNodeId: 'confirm',
    });
    executeWorkflow.mockRejectedValue(new WorkflowExecutionError('请填写模型'));
    const res = await handleRunWorkflow(
      workflow.id,
      post({
        name: workflow.name,
        graph: workflow.graph,
        runId: run.id,
        confirm: { nodeId: 'confirm', text: '就这个' },
        providerConfigs: CREDENTIALS,
      }),
    );
    const raw = await readSse(res);
    expect(raw).toContain('event: error');
    expect(raw).toContain('请填写模型');
    expect(getWorkflowRun(run.id)).toMatchObject({
      status: 'failed',
      pausedNodeId: null,
      nodeOutputs: { llm: { text: '请看' } },
    });
  });
});
