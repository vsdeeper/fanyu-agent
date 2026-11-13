import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UIMessage } from 'ai';

vi.mock('server-only', () => ({}));

const aiMocks = vi.hoisted(() => ({
  streamText: vi.fn(),
  pruneMessages: vi.fn(),
}));

const runtimeState = vi.hoisted(() => ({
  capabilities: {
    acceptsImageInput: true,
    usesSdkWebSearchTool: false,
    needsOpenaiStoreFalse: true,
  },
}));

vi.mock('ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('ai')>();
  return {
    ...actual,
    streamText: (...args: unknown[]) => aiMocks.streamText(...args),
    pruneMessages: (args: { messages: unknown[]; reasoning?: string }) =>
      aiMocks.pruneMessages(args),
    toUIMessageStream: () =>
      new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
    createUIMessageStream: () =>
      new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
    createUIMessageStreamResponse: () =>
      new Response(null, { headers: { 'content-type': 'text/event-stream' } }),
  };
});

vi.mock('@/lib/model/server/providers/resolve', () => ({
  getChatProviderRuntime: () => ({
    getClient: () => ({
      tools: { webSearch: () => ({}) },
      chat: (id: string) => ({ id }),
    }),
    getMainModel: (modelId: string) => ({ modelId }),
    getCapabilities: () => runtimeState.capabilities,
    getWebSearchArgs: () => ({}),
    getInstructions: ({ baseInstructions }: { baseInstructions: string }) => baseInstructions,
    getOpenAIOptions: () => ({ reasoningEffort: 'low' }),
  }),
  getChatProviderRuntimeFor: () => ({
    getClient: () => ({ chat: (id: string) => ({ id }) }),
  }),
}));

vi.mock('@/app/api/chats/_server/store', () => ({
  saveChat: vi.fn(async () => undefined),
  updateChatTitle: vi.fn(async () => undefined),
}));

import type { ModelRuntimeSettings } from '@/lib/model/types';
import { runWithModelSettings } from '@/lib/model/server/request-settings';

import { streamChatResponse } from './stream-chat';

const SETTINGS: ModelRuntimeSettings = {
  providerConfigs: [{ provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' }],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'pro-id', modelLite: 'lite-id', modelMini: 'mini-id' },
  generateImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-flare-vip', size: '2K' },
  editImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-sunburst-vip', size: '2K' },
};

const REASONING = '内部推理不应进模型';

function messages(): UIMessage[] {
  return [
    {
      id: 'a1',
      role: 'assistant',
      parts: [
        { type: 'reasoning', text: REASONING, state: 'done' },
        { type: 'text', text: '可见回答', state: 'done' },
      ],
    },
    { id: 'u1', role: 'user', parts: [{ type: 'text', text: '你好' }] },
  ];
}

type StreamArgs = {
  instructions?: string;
  system?: string;
  model?: { modelId?: string };
  messages?: Array<{ role?: string; content?: unknown }>;
  stopWhen?: Array<(options: { steps: unknown[] }) => boolean>;
  providerOptions?: { openai?: Record<string, unknown> };
};

async function runStream(): Promise<StreamArgs> {
  await runWithModelSettings(SETTINGS, () =>
    streamChatResponse({
      chatId: 'chat-1',
      messages: messages(),
      userLocation: undefined,
      abortSignal: new AbortController().signal,
      skipTitle: true,
    }),
  );
  return aiMocks.streamText.mock.calls[0]?.[0] as StreamArgs;
}

describe('streamChatResponse', () => {
  beforeEach(() => {
    aiMocks.streamText.mockReset();
    aiMocks.pruneMessages.mockReset();
    runtimeState.capabilities = {
      acceptsImageInput: true,
      usesSdkWebSearchTool: false,
      needsOpenaiStoreFalse: true,
    };
    aiMocks.streamText.mockImplementation(() => ({
      stream: new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
    }));
    aiMocks.pruneMessages.mockImplementation(
      (args: { messages: Array<{ role?: string; content?: unknown }>; reasoning?: string }) =>
        args.messages.map((message) => {
          if (!Array.isArray(message.content)) return { ...message };
          return {
            ...message,
            content: message.content.filter(
              (part) =>
                !(
                  part &&
                  typeof part === 'object' &&
                  'type' in part &&
                  (part as { type?: string }).type === 'reasoning'
                ),
            ),
          };
        }),
    );
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('把 instructions 传给模型，不传 system', async () => {
    const args = await runStream();
    expect(typeof args.instructions).toBe('string');
    expect(args.instructions).toContain('使用中文简体');
    expect(args).not.toHaveProperty('system');
    expect(args.model).toEqual({ modelId: 'mini-id' });
  });

  it('需要关闭 OpenAI store 时写入 store false', async () => {
    runtimeState.capabilities.needsOpenaiStoreFalse = true;
    const args = await runStream();
    expect(args.providerOptions?.openai?.store).toBe(false);
    expect(args.providerOptions?.openai?.reasoningEffort).toBe('low');
  });

  it('不需要关闭 OpenAI store 时不带 store 字段', async () => {
    runtimeState.capabilities.needsOpenaiStoreFalse = false;
    const args = await runStream();
    expect(args.providerOptions?.openai).not.toHaveProperty('store');
    expect(args.providerOptions?.openai?.reasoningEffort).toBe('low');
  });

  it('自然终止条件永不成立，步数到达四十步才停', async () => {
    const args = await runStream();
    const [natural, stepLimit] = args.stopWhen ?? [];
    expect(natural).toEqual(expect.any(Function));
    expect(stepLimit).toEqual(expect.any(Function));
    const steps = (count: number) => ({ steps: Array.from({ length: count }, () => ({})) });
    expect(natural?.(steps(0))).toBe(false);
    expect(natural?.(steps(40))).toBe(false);
    expect(stepLimit?.(steps(39))).toBe(false);
    expect(stepLimit?.(steps(40))).toBe(true);
    expect(stepLimit?.(steps(41))).toBe(false);
  });

  it('pruneMessages 只作用在模型入参，不改原消息里的推理', async () => {
    const source = messages();
    const reasoning = source[0]?.parts?.[0];
    await runWithModelSettings(SETTINGS, () =>
      streamChatResponse({
        chatId: 'chat-1',
        messages: source,
        userLocation: undefined,
        abortSignal: new AbortController().signal,
        skipTitle: true,
      }),
    );

    expect(aiMocks.pruneMessages).toHaveBeenCalledTimes(1);
    const pruneArg = aiMocks.pruneMessages.mock.calls[0]?.[0] as {
      reasoning?: string;
      messages: Array<{ role?: string; content?: unknown }>;
    };
    expect(pruneArg.reasoning).toBe('all');
    const assistantIn = pruneArg.messages.find((message) => message.role === 'assistant');
    expect(assistantIn?.content).toEqual(
      expect.arrayContaining([expect.objectContaining({ type: 'reasoning', text: REASONING })]),
    );

    const sent = (aiMocks.streamText.mock.calls[0]?.[0] as StreamArgs).messages ?? [];
    expect(JSON.stringify(sent)).not.toContain(REASONING);
    expect(JSON.stringify(sent)).toContain('可见回答');
    expect(source[0]?.parts?.[0]).toBe(reasoning);
    expect(reasoning).toMatchObject({ type: 'reasoning', text: REASONING });
  });
});
