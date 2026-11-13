import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expectFail, expectOk } from '../../../../../test/helpers/api';
import { ApiErrorCode } from '@/lib/server/api-response';

vi.mock('server-only', () => ({}));

const state = vi.hoisted(() => ({
  locked: false,
  lockedDir: '',
  failWrite: false,
  written: null as { dataDir: string; remoteDataDir: string } | null,
}));

vi.mock('@/lib/db/client', () => ({
  isDataDirLocked: () => state.locked,
  getDataDir: () => state.lockedDir,
}));

vi.mock('@/lib/server/local-config', async () => {
  const actual = await vi.importActual<typeof import('@/lib/server/local-config')>(
    '@/lib/server/local-config',
  );
  return {
    ...actual,
    writeLocalConfig: (config: { dataDir: string; remoteDataDir: string }) => {
      state.written = config;
      if (state.failWrite) throw new Error('disk');
    },
  };
});

import { handlePutAppConfig } from './handle-put';

function put(body: unknown, broken = false): Request {
  return new Request('http://localhost/api/app-config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: broken ? '{' : JSON.stringify(body),
  });
}

beforeEach(() => {
  state.locked = false;
  state.lockedDir = path.resolve('./data-a');
  state.failWrite = false;
  state.written = null;
});

describe('handlePutAppConfig', () => {
  it('无效 JSON 或缺少目录时返回 400', async () => {
    const invalid = await expectFail(
      await handlePutAppConfig(put(null, true)),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(invalid).toBe('无效 JSON');

    const empty = await expectFail(
      await handlePutAppConfig(put(null)),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(empty).toBe('参数无效');

    const noData = await expectFail(
      await handlePutAppConfig(put({ dataDir: '  ', remoteDataDir: './cloud' })),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(noData).toBe('请填写数据目录');

    const noRemote = await expectFail(
      await handlePutAppConfig(put({ dataDir: './data', remoteDataDir: 'a\nb' })),
      ApiErrorCode.INVALID_PARAMS,
      400,
    );
    expect(noRemote).toBe('请填写云盘备份目录');
    expect(state.written).toBeNull();
  });

  it('写入失败返回 500', async () => {
    state.failWrite = true;
    const message = await expectFail(
      await handlePutAppConfig(put({ dataDir: './data', remoteDataDir: './cloud' })),
      ApiErrorCode.INTERNAL_ERROR,
      500,
    );
    expect(message).toBe('服务暂时不可用，请稍后重试');
  });

  it('数据目录已锁定且路径变化时要求重启，未锁定则不用', async () => {
    state.locked = true;
    state.lockedDir = path.resolve('./data-a');
    const changed = await expectOk<{ restartRequired: boolean }>(
      await handlePutAppConfig(put({ dataDir: './data-b', remoteDataDir: './cloud' })),
    );
    expect(changed.restartRequired).toBe(true);
    expect(state.written).toEqual({ dataDir: './data-b', remoteDataDir: './cloud' });

    const same = await expectOk<{ restartRequired: boolean }>(
      await handlePutAppConfig(put({ dataDir: './data-a', remoteDataDir: './cloud' })),
    );
    expect(same.restartRequired).toBe(false);

    state.locked = false;
    const unlocked = await expectOk<{ restartRequired: boolean }>(
      await handlePutAppConfig(put({ dataDir: './data-b', remoteDataDir: './cloud' })),
    );
    expect(unlocked.restartRequired).toBe(false);
  });
});
