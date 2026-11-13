import { describe, expect, it, vi } from 'vitest';
import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { ApiErrorCode } from '@/lib/server/api-response';

vi.mock('server-only', () => ({}));

import { parseRegeoBody, parseUserLocation } from './parse-request';

function postJson(body: unknown): Request {
  return new Request('http://localhost/api/geo/regeo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('parseUserLocation', () => {
  it('非对象或 type 不是 approximate 时丢弃', () => {
    expect(parseUserLocation(null)).toBeUndefined();
    expect(parseUserLocation('shanghai')).toBeUndefined();
    expect(parseUserLocation({ type: 'exact', city: '上海' })).toBeUndefined();
  });

  it('只保留有内容的字符串字段并去掉空白', () => {
    expect(
      parseUserLocation({
        type: 'approximate',
        country: ' CN ',
        city: '  ',
        region: '上海',
        timezone: 8,
      }),
    ).toEqual({
      type: 'approximate',
      country: 'CN',
      region: '上海',
    });
  });
});

describe('parseRegeoBody', () => {
  it('非法 JSON 返回 400', async () => {
    const req = new Request('http://localhost/api/geo/regeo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });
    const result = await parseRegeoBody(req);
    expect(result).toBeInstanceOf(Response);
    const message = await expectFail(result as Response, ApiErrorCode.INVALID_PARAMS, 400);
    expect(message).toBe('无效 JSON');
  });

  it('经纬度超出范围或不是数字时拒绝', async () => {
    const result = await parseRegeoBody(postJson({ latitude: 91, longitude: 0 }));
    expect(result).toBeInstanceOf(Response);
    const message = await expectFail(result as Response, ApiErrorCode.INVALID_PARAMS, 400);
    expect(message).toBe('经纬度参数无效');
  });

  it('高德 Key 不是单行字符串时拒绝', async () => {
    const result = await parseRegeoBody(
      postJson({ latitude: 31, longitude: 121, amapWebKey: 'a\nb' }),
    );
    expect(result).toBeInstanceOf(Response);
    const message = await expectFail(result as Response, ApiErrorCode.INVALID_PARAMS, 400);
    expect(message).toBe('高德 Key 无效');
  });

  it('合法坐标会带上修剪后的 Key，空 Key 则省略', async () => {
    const withKey = await parseRegeoBody(
      postJson({ latitude: 31.2, longitude: 121.5, amapWebKey: '  key  ' }),
    );
    expect(withKey).toEqual({ latitude: 31.2, longitude: 121.5, amapWebKey: 'key' });

    const withoutKey = await parseRegeoBody(
      postJson({ latitude: 31.2, longitude: 121.5, amapWebKey: '' }),
    );
    expect(withoutKey).toEqual({ latitude: 31.2, longitude: 121.5 });
  });

  it('只含空白的高德 Key 视为无效', async () => {
    const result = await parseRegeoBody(
      postJson({ latitude: 31.2, longitude: 121.5, amapWebKey: '   ' }),
    );
    expect(result).toBeInstanceOf(Response);
    const message = await expectFail(result as Response, ApiErrorCode.INVALID_PARAMS, 400);
    expect(message).toBe('高德 Key 无效');
  });

  it('成功结果不是 Response', async () => {
    const result = await parseRegeoBody(postJson({ latitude: 0, longitude: 0 }));
    expect(result).not.toBeInstanceOf(Response);
    if (result instanceof Response) return;
    const res = Response.json({ code: 0, message: 'ok', data: result });
    await expect(expectOk(res)).resolves.toEqual({ latitude: 0, longitude: 0 });
  });
});
