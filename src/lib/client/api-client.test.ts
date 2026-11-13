import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('client-only', () => ({}));

const errorToast = vi.hoisted(() => vi.fn());

vi.mock('./antd-message', () => ({
  getAntdMessage: () => ({ error: errorToast }),
}));

import { apiDelete, apiGet, apiPatch, apiPost, apiPut, ApiClientError } from './api-client';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  errorToast.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('apiRequest', () => {
  it('code 不为 0 时抛出 ApiClientError 并提示', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 40401, message: '会话不存在', data: null }, 404),
    );
    await expect(apiGet('/api/chats/missing')).rejects.toMatchObject({
      name: 'ApiClientError',
      message: '会话不存在',
      code: 40401,
      status: 404,
    });
    expect(errorToast).toHaveBeenCalledWith('会话不存在');
  });

  it('silent 时不弹提示，仍然抛错', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 40001, message: '参数无效', data: null }, 400),
    );
    await expect(apiGet('/api/x', { silent: true })).rejects.toBeInstanceOf(ApiClientError);
    expect(errorToast).not.toHaveBeenCalled();
  });

  it('网络失败和无法解析的响应使用固定文案', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed to fetch'));
    await expect(apiGet('/api/x')).rejects.toMatchObject({ message: '网络连接失败，请稍后重试' });

    fetchMock.mockResolvedValue(new Response('not-json', { status: 200 }));
    await expect(apiGet('/api/x')).rejects.toMatchObject({ message: '响应格式错误' });
    expect(errorToast).toHaveBeenCalledWith('响应格式错误');
  });

  it('成功时返回 data，写请求带上 JSON', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ code: 0, message: 'ok', data: { id: '1' } }));
    await expect(apiPost('/api/chats', { title: '新对话' })).resolves.toEqual({ id: '1' });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ title: '新对话' }));
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');

    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse({ code: 0, message: 'ok', data: null })),
    );
    await apiPatch('/api/chats/1', { title: '改' });
    await apiPut('/api/app-config', { dataDir: './data' });
    await apiDelete('/api/chats/1');
    expect(fetchMock.mock.calls.map((call) => (call[1] as RequestInit).method)).toEqual([
      'POST',
      'PATCH',
      'PUT',
      'DELETE',
    ]);
  });
});
