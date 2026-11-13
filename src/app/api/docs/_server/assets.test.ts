import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const tempRoot = mkdtempSync(path.join(tmpdir(), 'fanyu-docs-'));

vi.mock('@/lib/db/client', () => ({
  getChatDir: () => path.join(tempRoot, 'chats'),
}));

import { DEFAULT_DESIGN_MD_FILENAME } from '../_shared/constants';
import { getDesignDoc, isValidDocId, resolveDesignMdFileName, saveDesignDoc } from './assets';

afterAll(() => {
  rmSync(tempRoot, { recursive: true, force: true });
});

describe('resolveDesignMdFileName', () => {
  it('空值和非法后缀回退 DESIGN.md，只取 basename', () => {
    expect(resolveDesignMdFileName(undefined)).toBe(DEFAULT_DESIGN_MD_FILENAME);
    expect(resolveDesignMdFileName('   ')).toBe(DEFAULT_DESIGN_MD_FILENAME);
    expect(resolveDesignMdFileName('notes.txt')).toBe(DEFAULT_DESIGN_MD_FILENAME);
    expect(resolveDesignMdFileName('../方案.md')).toBe('方案.md');
    expect(resolveDesignMdFileName('nested/方案.md')).toBe('方案.md');
  });
});

describe('saveDesignDoc / getDesignDoc', () => {
  it('拒绝非法 chatId', () => {
    expect(isValidDocId('../etc')).toBe(false);
    expect(() => saveDesignDoc({ chatId: '../etc', content: 'x' })).toThrow('invalid chatId');
  });

  it('落盘后能按 id 读回，字节数按 utf8 计算', () => {
    const content = '你好';
    const saved = saveDesignDoc({ chatId: 'chat-1', content, fileName: '方案.md' });
    expect(saved.fileName).toBe('方案.md');
    expect(saved.byteSize).toBe(Buffer.byteLength(content, 'utf8'));
    expect(getDesignDoc('chat-1', saved.id)).toEqual(saved);
  });

  it('元数据缺失或损坏时文件名回退 DESIGN.md', () => {
    const saved = saveDesignDoc({ chatId: 'chat-1', content: '# title', fileName: '方案.md' });
    const metaPath = path.join(tempRoot, 'chats', 'docs', 'chat-1', `${saved.id}.meta.json`);
    writeFileSync(metaPath, '{', 'utf8');
    expect(getDesignDoc('chat-1', saved.id)?.fileName).toBe(DEFAULT_DESIGN_MD_FILENAME);

    writeFileSync(metaPath, JSON.stringify({ fileName: 1 }), 'utf8');
    expect(getDesignDoc('chat-1', saved.id)?.fileName).toBe(DEFAULT_DESIGN_MD_FILENAME);
  });

  it('非法 id 或不存在的文件返回 undefined', () => {
    expect(getDesignDoc('chat-1', '../secret')).toBeUndefined();
    expect(getDesignDoc('chat-1', 'missing-id')).toBeUndefined();
  });
});
