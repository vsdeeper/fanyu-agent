import type { UIMessage } from 'ai';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/app/api/chats/_server/store', () => ({ chatExists: vi.fn(), loadChat: vi.fn() }));
vi.mock('@/app/api/images/_server/assets', () => ({ getAsset: vi.fn(), readAssetBytes: vi.fn() }));
vi.mock('@/app/api/docs/_server/assets', () => ({
  getDesignDoc: vi.fn(),
  getDesignDocFilePath: vi.fn(),
}));

import { collectMessageContent, deriveKnowledgeTitle } from './extract-message';

function message(id: string, role: UIMessage['role'], parts: unknown[]): UIMessage {
  return { id, role, parts } as UIMessage;
}

describe('collectMessageContent', () => {
  const messages = [
    message('u1', 'user', [{ type: 'text', text: '宋代经济怎么样' }]),
    message('a1', 'assistant', [
      { type: 'step-start' },
      {
        type: 'text',
        text: '宋代商业繁荣。\n\n**参考来源：**\n- [维基](https://wiki.example/song)',
      },
      {
        type: 'tool-generate_image',
        state: 'output-available',
        output: { ok: true, assets: [{ assetId: 'img1' }, { assetId: 'img2' }] },
      },
      {
        type: 'tool-generate_image',
        state: 'output-available',
        output: { ok: true, assetId: 'old' },
      },
      { type: 'tool-generate_image', state: 'output-available', output: { ok: false, error: 'x' } },
      {
        type: 'tool-save_design_md',
        state: 'output-available',
        output: { ok: true, assetId: 'doc1' },
      },
    ]),
  ];

  it('收集正文、提问、来源和附件 id，正文去掉参考来源段', () => {
    const collected = collectMessageContent(messages, 'a1');
    expect(collected.content).toBe('宋代商业繁荣。');
    expect(collected.question).toBe('宋代经济怎么样');
    expect(collected.sources).toEqual([{ url: 'https://wiki.example/song', title: '维基' }]);
    expect(collected.imageAssetIds).toEqual(['img1', 'img2', 'old']);
    expect(collected.docAssetIds).toEqual(['doc1']);
  });

  it('没有参考来源段时用 source-url part', () => {
    const collected = collectMessageContent(
      [
        message('a2', 'assistant', [
          { type: 'text', text: '答案' },
          { type: 'source-url', sourceId: 's', url: 'https://a.example', title: 'A' },
        ]),
      ],
      'a2',
    );
    expect(collected.sources).toEqual([{ url: 'https://a.example', title: 'A' }]);
    expect(collected.question).toBe('');
  });

  it('消息不存在或不是助手消息时抛错', () => {
    expect(() => collectMessageContent(messages, 'missing')).toThrow('消息不存在');
    expect(() => collectMessageContent(messages, 'u1')).toThrow('消息不存在');
  });
});

describe('deriveKnowledgeTitle', () => {
  it('优先用提问并截断', () => {
    expect(deriveKnowledgeTitle('  宋代\n经济  ', '正文')).toBe('宋代 经济');
    expect(deriveKnowledgeTitle('字'.repeat(50), '')).toBe(`${'字'.repeat(40)}…`);
  });

  it('提问为空时取正文第一行，再不行用附件名', () => {
    expect(deriveKnowledgeTitle('', '\n## 设计系统\n内容')).toBe('设计系统');
    expect(deriveKnowledgeTitle('', '', 'DESIGN.md')).toBe('DESIGN.md');
    expect(deriveKnowledgeTitle('', '')).toBe('未命名');
  });
});
