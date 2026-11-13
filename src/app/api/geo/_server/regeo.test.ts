import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { ApiErrorCode } from '@/lib/server/api-response';

vi.mock('server-only', () => ({}));

import { regeoFromCoordinates } from './regeo';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function amap(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('regeoFromCoordinates', () => {
  it('未填高德 Key 时失败', async () => {
    const message = await expectFail(
      await regeoFromCoordinates(31.2, 121.5, '  '),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(message).toBe('请先在应用配置中填写高德 Key');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('上游 HTTP 失败返回 50201', async () => {
    fetchMock.mockResolvedValue(amap({ status: '1' }, 500));
    const message = await expectFail(
      await regeoFromCoordinates(31.2, 121.5, 'amap-key'),
      ApiErrorCode.AMAP_UPSTREAM,
      502,
    );
    expect(message).toBe('高德请求失败');
  });

  it('网络异常返回 50201', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const message = await expectFail(
      await regeoFromCoordinates(31.2, 121.5, 'amap-key'),
      ApiErrorCode.AMAP_UPSTREAM,
      502,
    );
    expect(message).toBe('高德网络错误');
  });

  it('高德 status 不是 1 时返回 50201', async () => {
    fetchMock.mockResolvedValue(amap({ status: '0', info: 'INVALID_USER_KEY' }));
    const message = await expectFail(
      await regeoFromCoordinates(31.2, 121.5, 'amap-key'),
      ApiErrorCode.AMAP_UPSTREAM,
      502,
    );
    expect(message).toBe('无法解析位置信息');
  });

  it('按经度,纬度请求，并把国名与空 city 收成近似位置', async () => {
    fetchMock.mockResolvedValue(
      amap({
        status: '1',
        regeocode: {
          addressComponent: {
            country: '中国',
            province: '上海市',
            city: [],
            district: '浦东新区',
          },
        },
      }),
    );

    const data = await expectOk<{
      type: string;
      country: string;
      city?: string;
      region?: string;
    }>(await regeoFromCoordinates(31.2, 121.473701, 'amap-key'));

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe('https://restapi.amap.com/v3/geocode/regeo');
    expect(url.searchParams.get('key')).toBe('amap-key');
    expect(url.searchParams.get('location')).toBe('121.473701,31.200000');
    expect(data).toEqual({
      type: 'approximate',
      country: 'CN',
      city: '上海市',
      region: '上海市',
    });
  });

  it('两位国家码转成大写，没有城市时不带 city', async () => {
    fetchMock.mockResolvedValue(
      amap({
        status: '1',
        regeocode: { addressComponent: { country: 'us', province: '', city: '' } },
      }),
    );
    const data = await expectOk(await regeoFromCoordinates(1, 2, 'amap-key'));
    expect(data).toEqual({ type: 'approximate', country: 'US' });
  });
});
