import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const streamChatResponse = vi.hoisted(() => vi.fn());
const runWithModelSettings = vi.hoisted(() =>
  vi.fn((_settings: unknown, fn: () => unknown) => fn()),
);
const loadChat = vi.hoisted(() => vi.fn());
const saveChat = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock('./stream-chat', () => ({ streamChatResponse }));
vi.mock('@/lib/model/server/request-settings', () => ({ runWithModelSettings }));
vi.mock('@/app/api/chats/_server/store', () => ({
  loadChat,
  saveChat,
}));

import { ApiErrorCode } from '@/lib/server/api-response';
import type { ModelRuntimeSettings } from '@/lib/model/types';
import { expectFail } from '../../../../../test/helpers/api';

import { handleChatApiPost } from './handle-post';

const SETTINGS: ModelRuntimeSettings = {
  providerConfigs: [
    { provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' },
    { provider: 'laozhang', apiKey: 'k', baseUrl: 'https://example.test' },
  ],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'pro-id', modelLite: 'lite-id', modelMini: 'mini-id' },
  generateImage: {
    provider: 'laozhang',
    modelId: 'gpt-image-2.5-flare-vip',
    size: '2K',
    quality: 'xhigh',
  },
  editImage: {
    provider: 'laozhang',
    modelId: 'gpt-image-2.5-sunburst-vip',
    size: '2K',
    quality: 'xhigh',
  },
};

function post(body: unknown): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('handleChatApiPost', () => {
  beforeEach(() => {
    streamChatResponse.mockReset();
    runWithModelSettings.mockClear();
    loadChat.mockReset();
    saveChat.mockClear();
    runWithModelSettings.mockImplementation((_settings: unknown, fn: () => unknown) => fn());
    streamChatResponse.mockResolvedValue(
      new Response('data: ok\n\n', {
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
      }),
    );
    loadChat.mockRejectedValue(new Error('无会话'));
  });

  it('缺少模型配置时返回 400 信封', async () => {
    const message = await expectFail(
      await handleChatApiPost(post({ id: 'chat-1' })),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(message).toBe('缺少模型配置');
  });

  it('设置不合法时返回 400 信封', async () => {
    const message = await expectFail(
      await handleChatApiPost(post({ id: 'chat-1', settings: {}, message: { id: 'm1' } })),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(message).toBe('请至少配置一个供应商');
  });

  it('缺少会话 id 时返回 400 信封', async () => {
    const message = await expectFail(
      await handleChatApiPost(
        post({
          settings: SETTINGS,
          message: { id: 'm1', role: 'user', parts: [{ type: 'text', text: '你好' }] },
        }),
      ),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(message).toBe('缺少会话或消息内容');
  });

  it('缺少消息时返回 400 信封', async () => {
    const message = await expectFail(
      await handleChatApiPost(post({ id: 'chat-1', settings: SETTINGS })),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(message).toBe('缺少会话或消息内容');
    expect(saveChat).not.toHaveBeenCalled();
  });

  it('非法 JSON 会向上抛出', async () => {
    await expect(handleChatApiPost(post('{'))).rejects.toThrow();
  });

  it('合法请求走模型配置作用域并返回事件流', async () => {
    const req = post({
      id: 'chat-1',
      message: { id: 'm1', role: 'user', parts: [{ type: 'text', text: '你好' }] },
      userLocation: { type: 'approximate', city: '杭州' },
      settings: SETTINGS,
    });
    const res = await handleChatApiPost(req);

    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(runWithModelSettings).toHaveBeenCalledTimes(1);
    expect(runWithModelSettings.mock.calls[0]?.[0]).toMatchObject({
      chatProvider: 'deepseek',
      chatModels: { modelMini: 'mini-id' },
    });
    expect(saveChat).toHaveBeenCalledWith(
      expect.objectContaining({
        chatId: 'chat-1',
        messages: [expect.objectContaining({ id: 'm1' })],
      }),
    );
    expect(streamChatResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        chatId: 'chat-1',
        abortSignal: req.signal,
        userLocation: { type: 'approximate', city: '杭州' },
      }),
    );
  });
});
