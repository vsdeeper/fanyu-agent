import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const tempRoot = mkdtempSync(path.join(tmpdir(), 'fanyu-docs-serve-'));

vi.mock('@/lib/db/client', () => ({
  getChatDir: () => path.join(tempRoot, 'chats'),
}));

import { DESIGN_MD_MIME_TYPE } from '../_shared/constants';
import { saveDesignDoc } from './assets';
import { serveDesignDoc } from './serve-asset';

afterAll(() => {
  rmSync(tempRoot, { recursive: true, force: true });
});

describe('serveDesignDoc', () => {
  it('不存在时返回 404', async () => {
    const res = serveDesignDoc('chat-1', 'missing');
    expect(res.status).toBe(404);
    await expect(res.text()).resolves.toBe('Not Found');
  });

  it('按附件下载，中文文件名走 RFC 5987', async () => {
    const saved = saveDesignDoc({
      chatId: 'chat-1',
      content: '你好',
      fileName: '方案.md',
    });
    const res = serveDesignDoc(`  ${saved.chatId}  `, `  ${saved.id}  `);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe(DESIGN_MD_MIME_TYPE);
    expect(res.headers.get('Cache-Control')).toContain('immutable');
    const disposition = res.headers.get('Content-Disposition') ?? '';
    expect(disposition).toContain('filename="__.md"');
    expect(disposition).toContain(`filename*=UTF-8''${encodeURIComponent('方案.md')}`);
    await expect(res.text()).resolves.toBe('你好');
  });
});
