import { describe, expect, it } from 'vitest';
import { expectFail, expectOk } from '../../../test/helpers/api';
import { ApiErrorCode, jsonFail, jsonOk, readApiData } from './api-response';

describe('jsonOk / jsonFail', () => {
  it('成功信封 code 为 0', async () => {
    const data = await expectOk<{ id: string }>(jsonOk({ id: 'c1' }));
    expect(data).toEqual({ id: 'c1' });
  });

  it('失败信封带上业务码和 HTTP 状态', async () => {
    const message = await expectFail(
      jsonFail(ApiErrorCode.INVALID_PARAMS, '参数无效', 400),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(message).toBe('参数无效');
  });
});

describe('readApiData', () => {
  it('code 为 0 时返回 data', async () => {
    const res = jsonOk({ name: '凡域' });
    await expect(readApiData<{ name: string }>(res)).resolves.toEqual({ name: '凡域' });
  });

  it('code 不为 0 时抛出 Error，文案用信封 message', async () => {
    const res = jsonFail(ApiErrorCode.CHAT_NOT_FOUND, '会话不存在', 404);
    await expect(readApiData(res)).rejects.toThrow('会话不存在');
  });

  it('失败且 message 为空时用兜底文案', async () => {
    const res = Response.json({ code: ApiErrorCode.INTERNAL_ERROR, message: '', data: null });
    await expect(readApiData(res)).rejects.toThrow('请求失败');
  });
});
