import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { ApiErrorCode } from '@/lib/server/api-response';

vi.mock('server-only', () => ({}));

import { handleRegeoPost } from './handle-regeo';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('handleRegeoPost', () => {
  it('参数无效时直接返回，不请求高德', async () => {
    const req = new Request('http://localhost/api/geo/regeo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: '北纬', longitude: 121 }),
    });
    const message = await expectFail(await handleRegeoPost(req), ApiErrorCode.INVALID_PARAMS, 400);
    expect(message).toBe('经纬度参数无效');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('解析通过后把坐标交给逆地理', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          status: '1',
          regeocode: {
            addressComponent: { country: '中国', province: '浙江省', city: '杭州市' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const req = new Request('http://localhost/api/geo/regeo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitude: 30.25, longitude: 120.15, amapWebKey: 'amap-key' }),
    });
    const data = await expectOk(await handleRegeoPost(req));
    expect(data).toEqual({
      type: 'approximate',
      country: 'CN',
      city: '杭州市',
      region: '浙江省',
    });
  });
});
