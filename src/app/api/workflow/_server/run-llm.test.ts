import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const caps = vi.hoisted(() => ({
  needsOpenaiStoreFalse: true,
  openAIOptions: {} as Record<string, unknown>,
}));

const streamParts = vi.hoisted(() => ({ parts: [] as unknown[] }));
const resultText = vi.hoisted(() => ({ value: '甲乙' }));

const streamText = vi.hoisted(() =>
  vi.fn(() => ({
    stream: (async function* () {
      for (const part of streamParts.parts) yield part;
    })(),
    text: Promise.resolve(resultText.value),
  })),
);

const extractWorkflowChoices = vi.hoisted(() =>
  vi.fn(async () => [] as { id: string; title: string; summary: string; detail: string }[]),
);

vi.mock('ai', () => ({
  streamText,
  stepCountIs: (count: number) => ({ type: 'step-count', count }),
}));

vi.mock('./extract-choices', () => ({
  extractWorkflowChoices,
}));

vi.mock('@/lib/model/server/providers/resolve', () => ({
  getChatProviderRuntimeFor: () => ({
    getCapabilities: () => ({
      acceptsImageInput: false,
      usesSdkWebSearchTool: false,
      needsOpenaiStoreFalse: caps.needsOpenaiStoreFalse,
    }),
    getInstructions: ({ baseInstructions }: { baseInstructions: string }) => baseInstructions,
    getMainModel: (modelId: string) => ({ modelId }),
    getClient: () => ({ tools: { webSearch: () => ({ type: 'web' }) } }),
    getWebSearchArgs: () => ({}),
    getOpenAIOptions: () => caps.openAIOptions,
  }),
}));

import { MISSING_CREDENTIAL_MESSAGE } from '../_shared/constants';
import { WorkflowExecutionError } from '../_shared/execute';
import { runWorkflowLlm } from './run-llm';

const CREDENTIALS = [
  { provider: 'deepseek' as const, apiKey: 'k', baseUrl: 'https://example.test' },
];

let info: ReturnType<typeof vi.spyOn> | undefined;

function llmArgs(patch: { providerConfigs?: typeof CREDENTIALS } = {}) {
  const deltas: string[] = [];
  const args = {
    nodeId: 'llm',
    provider: 'deepseek' as const,
    modelId: 'deepseek-v4',
    system: '系统提示',
    user: '用户提示',
    useLocation: false,
    webSearch: false,
    providerConfigs: patch.providerConfigs ?? CREDENTIALS,
    onDelta: (delta: string) => {
      deltas.push(delta);
    },
  };
  return { args, deltas };
}

beforeEach(() => {
  caps.needsOpenaiStoreFalse = true;
  caps.openAIOptions = { reasoningEffort: 'high' };
  resultText.value = '甲乙';
  streamParts.parts = [
    { type: 'text-delta', text: '甲' },
    { type: 'text-delta', text: '乙' },
  ];
  streamText.mockClear();
  extractWorkflowChoices.mockReset();
  extractWorkflowChoices.mockResolvedValue([]);
  info = vi.spyOn(console, 'info').mockImplementation(() => {});
});

afterEach(() => {
  info?.mockRestore();
});

type StreamCall = {
  providerOptions: { openai: Record<string, unknown> };
  messages: unknown;
  model: unknown;
  instructions: string;
  tools?: unknown;
};

function firstStreamCall(): StreamCall {
  const calls = streamText.mock.calls as unknown as Array<[StreamCall]>;
  const call = calls[0]?.[0];
  if (!call) throw new Error('streamText 未被调用');
  return call;
}

describe('runWorkflowLlm', () => {
  it('needsOpenaiStoreFalse 为 true 时带上 store:false，返回正文与空来源', async () => {
    const { args, deltas } = llmArgs();
    const result = await runWorkflowLlm(args);
    expect(result).toEqual({ text: '甲乙', sources: [], choices: [] });
    expect(extractWorkflowChoices).not.toHaveBeenCalled();
    expect(deltas).toEqual(['甲', '乙']);

    const call = firstStreamCall();
    expect(call.providerOptions.openai).toEqual({ store: false, reasoningEffort: 'high' });
    expect(call.messages).toEqual([{ role: 'user', content: '用户提示' }]);
    expect(call.model).toEqual({ modelId: 'deepseek-v4' });
    expect(call.instructions).toBe('系统提示');
    expect(call.tools).toBeUndefined();
  });

  it('needsOpenaiStoreFalse 为 false 时不带 store', async () => {
    caps.needsOpenaiStoreFalse = false;
    const { args } = llmArgs();
    await runWorkflowLlm(args);
    const call = firstStreamCall();
    expect(call.providerOptions.openai).toEqual({ reasoningEffort: 'high' });
    expect(call.providerOptions.openai).not.toHaveProperty('store');
  });

  it('参考来源只保留正文脚注引用的条目，顺序对齐正文引用', async () => {
    streamParts.parts = [
      { type: 'text-delta', text: '答' },
      { type: 'source', sourceType: 'url', url: 'https://ark.test', title: '方舟来源' },
      {
        type: 'tool-result',
        toolName: 'web_search',
        output: {
          ok: true,
          results: [
            {
              title: '工具来源',
              link: 'https://tool.test',
              snippet: '摘要',
              publishDate: '2026-05',
            },
            { title: '未引用', link: 'https://unused.test', snippet: '不该出现' },
            { title: '方舟重复', link: 'https://ark.test' },
          ],
        },
      },
    ];
    resultText.value = '先引[1](https://tool.test)\n再引[2](https://ark.test)';
    const { args } = llmArgs();
    const result = await runWorkflowLlm(args);
    expect(result.text).toBe(resultText.value);
    expect(result.choices).toEqual([]);
    expect(result.sources).toEqual([
      { title: '工具来源', url: 'https://tool.test', blurb: '摘要', publishedAt: '2026-05' },
      { title: '方舟来源', url: 'https://ark.test' },
    ]);
  });

  it('系统提示要求选项时另取选项，并提醒正文不要写 JSON', async () => {
    const choice = { id: '1', title: '甲', summary: '', detail: '详' };
    extractWorkflowChoices.mockResolvedValue([choice]);
    const { args } = llmArgs();
    args.system = '先写调研。options 给出';
    const result = await runWorkflowLlm(args);
    expect(result.choices).toEqual([choice]);
    expect(extractWorkflowChoices).toHaveBeenCalledWith(
      expect.objectContaining({
        article: '甲乙',
        providerOptions: { openai: { store: false, reasoningEffort: 'high' } },
      }),
    );
    expect(firstStreamCall().instructions).toContain('不要输出 JSON');
  });

  it('提取为空时从正文里的选项 JSON 回读', async () => {
    extractWorkflowChoices.mockResolvedValue([]);
    resultText.value = [
      '说明',
      '```json',
      '{"options":[{"id":"1","title":"讲法","detail":"先讲清楚"}]}',
      '```',
    ].join('\n');
    const { args } = llmArgs();
    args.system = '先写调研。options 给出';
    const result = await runWorkflowLlm(args);
    expect(result.choices).toEqual([{ id: '1', title: '讲法', summary: '', detail: '先讲清楚' }]);
  });

  it('没有该供应商密钥时不调用模型', async () => {
    const { args } = llmArgs({ providerConfigs: [] });
    await expect(runWorkflowLlm(args)).rejects.toBeInstanceOf(WorkflowExecutionError);
    await expect(runWorkflowLlm(args)).rejects.toThrow(MISSING_CREDENTIAL_MESSAGE);
    expect(streamText).not.toHaveBeenCalled();
  });
});
