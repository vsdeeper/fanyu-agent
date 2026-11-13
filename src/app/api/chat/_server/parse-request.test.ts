import { describe, expect, it } from 'vitest';

import type { ModelRuntimeSettings } from '@/lib/model/types';

import { parseChatPostBody } from './parse-request';

const VALID_SETTINGS: ModelRuntimeSettings = {
  providerConfigs: [
    { provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' },
    { provider: 'laozhang', apiKey: 'k', baseUrl: 'https://example.test' },
  ],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'pro-id', modelLite: 'lite-id', modelMini: 'mini-id' },
  reasoningEffort: 'high',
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

function jsonRequest(body: unknown): Request {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('parseChatPostBody', () => {
  it('缺少模型配置时返回错误', async () => {
    const result = await parseChatPostBody(jsonRequest({ id: 'chat-1' }));
    expect(result).toEqual({ error: '缺少模型配置' });
  });

  it('供应商为空时返回错误', async () => {
    const result = await parseChatPostBody(jsonRequest({ id: 'chat-1', settings: {} }));
    expect(result).toEqual({ error: '请至少配置一个供应商' });
  });

  it('未填对话三档模型时返回错误', async () => {
    const result = await parseChatPostBody(
      jsonRequest({
        id: 'chat-1',
        settings: {
          ...VALID_SETTINGS,
          chatModels: { modelPro: 'pro-id' },
        },
      }),
    );
    expect(result).toEqual({ error: '请填写对话三档模型' });
  });

  it('非法 JSON 会抛出', async () => {
    await expect(parseChatPostBody(jsonRequest('{'))).rejects.toThrow();
  });

  it('id 不是字符串时收成空串', async () => {
    const result = await parseChatPostBody(jsonRequest({ id: 1, settings: VALID_SETTINGS }));
    expect(result).toMatchObject({ id: '' });
    expect('error' in result).toBe(false);
  });

  it('合法请求解析出会话、消息和设置', async () => {
    const message = {
      id: 'm1',
      role: 'user',
      parts: [{ type: 'text', text: '你好' }],
    };
    const userLocation = { type: 'approximate', city: '杭州' };
    const result = await parseChatPostBody(
      jsonRequest({
        id: 'chat-1',
        message,
        userLocation,
        settings: VALID_SETTINGS,
      }),
    );

    expect(result).toMatchObject({
      id: 'chat-1',
      message,
      userLocation,
      settings: {
        chatProvider: 'deepseek',
        chatModels: { modelPro: 'pro-id', modelLite: 'lite-id', modelMini: 'mini-id' },
        reasoningEffort: 'high',
      },
    });
  });
});
