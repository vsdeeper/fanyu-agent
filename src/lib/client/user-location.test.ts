import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('client-only', () => ({}));

const state = vi.hoisted(() => ({ amapWebKey: '' }));
const apiPost = vi.hoisted(() => vi.fn());

vi.mock('@/lib/client/api-client', () => ({
  apiPost: (...args: unknown[]) => apiPost(...args),
}));

vi.mock('@/stores/chat-settings', () => ({
  useChatSettingsStore: {
    getState: () => ({ amapWebKey: state.amapWebKey }),
  },
}));

const getCurrentPosition = vi.fn();

async function loadLocation() {
  vi.resetModules();
  return import('./user-location');
}

beforeEach(() => {
  state.amapWebKey = '';
  apiPost.mockReset();
  getCurrentPosition.mockReset();
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });
});

describe('getUserLocation', () => {
  it('定位或逆地理失败时返回兜底且不写入缓存', async () => {
    getCurrentPosition.mockImplementation((_ok: unknown, reject: (err: Error) => void) => {
      reject(new Error('denied'));
    });
    const first = await loadLocation();
    const fallback = await first.getUserLocation();
    expect(fallback.type).toBe('approximate');
    expect(fallback.country).toBe('CN');
    expect(fallback.timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(first.getCachedUserLocation()).toBeNull();
    expect(apiPost).not.toHaveBeenCalled();

    await first.getUserLocation();
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
  });

  it('没有定位能力时同样走兜底', async () => {
    vi.stubGlobal('navigator', {});
    const mod = await loadLocation();
    const location = await mod.getUserLocation();
    expect(location.country).toBe('CN');
    expect(mod.getCachedUserLocation()).toBeNull();
  });

  it('成功后缓存，并在有高德 Key 时一并提交', async () => {
    state.amapWebKey = ' amap-key ';
    getCurrentPosition.mockImplementation(
      (ok: (pos: { coords: { latitude: number; longitude: number } }) => void) => {
        ok({ coords: { latitude: 31.2, longitude: 121.5 } });
      },
    );
    apiPost.mockResolvedValue({
      type: 'approximate',
      country: 'CN',
      city: '上海',
      region: '上海市',
    });

    const mod = await loadLocation();
    const location = await mod.getUserLocation();
    expect(apiPost).toHaveBeenCalledWith(
      '/api/geo/regeo',
      { latitude: 31.2, longitude: 121.5, amapWebKey: 'amap-key' },
      { silent: true },
    );
    expect(location.city).toBe('上海');
    expect(mod.getCachedUserLocation()).toEqual(location);

    await mod.getUserLocation();
    expect(apiPost).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('返回的不是近似位置时不缓存', async () => {
    getCurrentPosition.mockImplementation(
      (ok: (pos: { coords: { latitude: number; longitude: number } }) => void) => {
        ok({ coords: { latitude: 1, longitude: 2 } });
      },
    );
    apiPost.mockResolvedValue({ type: 'exact' });
    const mod = await loadLocation();
    const location = await mod.getUserLocation();
    expect(location.city).toBeUndefined();
    expect(mod.getCachedUserLocation()).toBeNull();
    expect(apiPost.mock.calls[0]?.[1]).toEqual({ latitude: 1, longitude: 2 });
  });
});
