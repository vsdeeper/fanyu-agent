import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { expectFail } from '../../../../../test/helpers/api';
import { serveKnowledgeAsset } from './serve-asset';

const INSIDE = 'inside-asset-bytes';
const SECRET = 'OUTSIDE-SECRET-BYTES';

describe('serveKnowledgeAsset', () => {
  let root = '';
  let insideFile = '';
  let outsideFile = '';

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'knowledge-asset-'));
    const entryDir = path.join(root, 'entry1');
    mkdirSync(entryDir);
    insideFile = path.join(entryDir, 'asset1');
    outsideFile = path.join(root, 'secret');
    writeFileSync(insideFile, INSIDE);
    writeFileSync(outsideFile, SECRET);
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('路径不合法时不应请求引擎'))),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(root, { recursive: true, force: true });
  });

  it('.. 或绝对路径不能读到目录外的假文件', async () => {
    const cases = [
      ['..', 'secret'],
      ['entry1', '..'],
      ['../secret', 'asset1'],
      [outsideFile, 'asset1'],
      ['entry1', outsideFile],
    ] as const;

    for (const [entryId, assetId] of cases) {
      const message = await expectFail(await serveKnowledgeAsset(entryId, assetId), 40407, 404);
      expect(message).toBe('附件不存在');
      expect(message).not.toContain(SECRET);
    }

    expect(fetch).not.toHaveBeenCalled();
    expect(readFileSync(outsideFile, 'utf8')).toBe(SECRET);
    expect(readFileSync(insideFile, 'utf8')).toBe(INSIDE);
  });

  it('合法 id 只转发条目目录内的附件，响应里没有目录外的内容', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        expect(url).toBe('http://127.0.0.1:8765/entries/entry1/assets/asset1');
        expect(url).not.toContain(outsideFile);
        return new Response(readFileSync(insideFile), {
          status: 200,
          headers: { 'content-type': 'text/plain' },
        });
      }),
    );

    const res = await serveKnowledgeAsset('entry1', 'asset1');
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(body).toBe(INSIDE);
    expect(body).not.toContain(SECRET);
    expect(readFileSync(outsideFile, 'utf8')).toBe(SECRET);
  });
});
