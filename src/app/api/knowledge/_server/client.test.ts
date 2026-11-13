import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { expectFail } from '../../../../../test/helpers/api';
import { getEngineEntry, KnowledgeEngineUnavailableError, listEngineEntries } from './client';
import { knowledgeFailure } from './respond';

/** 映射表在 respond.test.ts。这里只确认连不上时 client 抛出的错误能落到 50303。 */
async function expectUnavailable(run: () => Promise<unknown>, cause: unknown): Promise<void> {
  let error: unknown;
  try {
    await run();
  } catch (err) {
    error = err;
  }
  expect(error).toBeInstanceOf(KnowledgeEngineUnavailableError);
  expect((error as { cause?: unknown }).cause).toBe(cause);
  const message = await expectFail(knowledgeFailure(error, 'list'), 50303, 503);
  expect(message).not.toMatch(/fetch failed|ECONNREFUSED/i);
}

describe('知识库引擎连不上', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fetch 抛错时返回可映射成 50303 的不可用错误', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cause = new TypeError('fetch failed');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        throw cause;
      }),
    );

    await expectUnavailable(() => listEngineEntries(1, 20), cause);
    expect(vi.mocked(fetch).mock.calls[0]?.[0]).toBe(
      'http://127.0.0.1:8765/entries?page=1&pageSize=20',
    );
  });

  it('连接被拒绝时同样可映射成 50303', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:8765'), {
      code: 'ECONNREFUSED',
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(cause)),
    );

    await expectUnavailable(() => getEngineEntry('abc'), cause);
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toContain(
      'http://127.0.0.1:8765/entries/abc',
    );
  });
});
