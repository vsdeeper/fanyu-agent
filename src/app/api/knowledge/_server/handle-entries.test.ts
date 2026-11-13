import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

vi.mock('./extract-message', () => ({
  extractMessageForKnowledge: vi.fn(),
  KnowledgeSourceNotFoundError: class KnowledgeSourceNotFoundError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'KnowledgeSourceNotFoundError';
    }
  },
  KnowledgeEmptyMessageError: class KnowledgeEmptyMessageError extends Error {
    constructor() {
      super('message has no content');
      this.name = 'KnowledgeEmptyMessageError';
    }
  },
}));

vi.mock('@/app/api/chats/_server/store', () => ({
  chatExists: vi.fn(async () => true),
}));

vi.mock('./client', async () => {
  const actual = await vi.importActual<typeof import('./client')>('./client');
  return {
    ...actual,
    createEngineEntry: vi.fn(),
  };
});

import { chatExists } from '@/app/api/chats/_server/store';
import { expectFail, expectOk } from '../../../../../test/helpers/api';
import type { AddToKnowledgeResult } from '../_shared/types';
import {
  createEngineEntry,
  KnowledgeEngineError,
  type EngineEntry,
  type EngineEntryInput,
} from './client';
import { extractMessageForKnowledge } from './extract-message';
import { handleCreateEntry } from './handle-entries';

const EXTRACTED: EngineEntryInput = {
  title: '规则标题',
  content: '助手回答',
  question: '用户提问',
  sources: [],
  chatId: 'chat1',
  messageId: 'msg1',
  assets: [],
};

const UPDATED: EngineEntry = {
  id: 'entry1',
  title: '覆盖后的标题',
  question: '用户提问',
  excerpt: '新正文',
  chatId: 'chat1',
  messageId: 'msg1',
  imageCount: 1,
  documentCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-02-01T00:00:00.000Z',
  content: '覆盖后的正文',
  sources: [],
  assets: [
    {
      id: 'asset1',
      kind: 'image',
      fileName: 'a.png',
      mediaType: 'image/png',
      byteSize: 4,
      description: '图',
    },
  ],
};

function createRequest(body: unknown): Request {
  return new Request('http://local.test/api/knowledge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.mocked(extractMessageForKnowledge).mockClear();
  vi.mocked(chatExists).mockResolvedValue(true);
  vi.mocked(extractMessageForKnowledge).mockResolvedValue(EXTRACTED);
  vi.mocked(createEngineEntry).mockReset();
  vi.mocked(createEngineEntry).mockImplementation(async (input: EngineEntryInput) => {
    if (!input.overwrite) throw new KnowledgeEngineError(409, 'entry_edited');
    return { entry: UPDATED, created: false };
  });
});

describe('handleCreateEntry', () => {
  it('条目改过且未带 overwrite 时返回 40906', async () => {
    const res = await handleCreateEntry(createRequest({ chatId: 'chat1', messageId: 'msg1' }));

    expect(await expectFail(res, 40906, 409)).toBe('知识库中的这条内容已修改过');
    expect(createEngineEntry).toHaveBeenCalledTimes(1);
    expect(vi.mocked(createEngineEntry).mock.calls[0]?.[0]).toMatchObject({
      content: '助手回答',
      messageId: 'msg1',
    });
    expect(vi.mocked(createEngineEntry).mock.calls[0]?.[0].overwrite).toBeUndefined();
  });

  it('带 overwrite 后覆盖并返回引擎里的新条目', async () => {
    const data = await expectOk<AddToKnowledgeResult>(
      await handleCreateEntry(
        createRequest({ chatId: 'chat1', messageId: 'msg1', overwrite: true }),
      ),
    );

    expect(createEngineEntry).toHaveBeenCalledWith(
      expect.objectContaining({ overwrite: true, content: '助手回答' }),
    );
    expect(data.created).toBe(false);
    expect(data.entry).toMatchObject({
      id: 'entry1',
      title: '覆盖后的标题',
      content: '覆盖后的正文',
      chatExists: true,
    });
    expect(data.entry.assets[0]?.url).toBe('/api/knowledge/entry1/assets/asset1');
  });
});
