import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const caps = vi.hoisted(() => ({
  needsOpenaiStoreFalse: true,
  openAIOptions: {} as Record<string, unknown>,
}));

const streamText = vi.hoisted(() =>
  vi.fn(() => ({
    textStream: (async function* () {
      yield '甲';
      yield '乙';
    })(),
    text: Promise.resolve('甲乙'),
  })),
);

vi.mock('ai', () => ({
  streamText,
  stepCountIs: (count: number) => ({ type: 'step-count', count }),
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

import { MISSING_CREDENTIAL_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { WorkflowExecutionError } from '@/app/api/workflow/_shared/execute';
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
  streamText.mockClear();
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
  it('needsOpenaiStoreFalse 为 true 时带上 store:false', async () => {
    const { args, deltas } = llmArgs();
    const text = await runWorkflowLlm(args);
    expect(text).toBe('甲乙');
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

  it('没有该供应商密钥时不调用模型', async () => {
    const { args } = llmArgs({ providerConfigs: [] });
    await expect(runWorkflowLlm(args)).rejects.toBeInstanceOf(WorkflowExecutionError);
    await expect(runWorkflowLlm(args)).rejects.toThrow(MISSING_CREDENTIAL_MESSAGE);
    expect(streamText).not.toHaveBeenCalled();
  });
});
