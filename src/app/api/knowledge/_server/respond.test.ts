import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  KnowledgeEngineError,
  KnowledgeEngineUnavailableError,
  KnowledgeEntryNotFoundError,
} from './client';
import { knowledgeFailure } from './respond';

async function envelope(err: unknown) {
  const res = knowledgeFailure(err, 'test');
  return { status: res.status, body: (await res.json()) as { code: number; message: string } };
}

describe('knowledgeFailure', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});

  it('条目不存在返回 404', async () => {
    const { status, body } = await envelope(new KnowledgeEntryNotFoundError());
    expect(status).toBe(404);
    expect(body.code).toBe(40407);
  });

  it('引擎连不上返回 503 和服务不可用码', async () => {
    const { status, body } = await envelope(new KnowledgeEngineUnavailableError());
    expect(status).toBe(503);
    expect(body.code).toBe(50303);
  });

  it('条目改过返回 409 和 40906', async () => {
    const { status, body } = await envelope(new KnowledgeEngineError(409, 'entry_edited'));
    expect(status).toBe(409);
    expect(body.code).toBe(40906);
  });

  it('附件过大返回 413 与具体提示', async () => {
    const { status, body } = await envelope(new KnowledgeEngineError(413, 'payload_too_large'));
    expect(status).toBe(413);
    expect(body).toMatchObject({ code: 40001, message: '图片或文档太大，无法添加到知识库' });
  });

  it('400 按 detail 给出提示，未知 detail 按参数无效', async () => {
    expect((await envelope(new KnowledgeEngineError(400, 'too_many_assets'))).body.message).toBe(
      '图片太多，最多添加 20 个附件',
    );
    expect((await envelope(new KnowledgeEngineError(400, 'empty_entry'))).body.message).toBe(
      '这条消息没有可收藏的内容',
    );
    const unknown = await envelope(new KnowledgeEngineError(400, 'asset_count_mismatch'));
    expect(unknown.status).toBe(400);
    expect(unknown.body).toMatchObject({ code: 40001, message: '参数无效' });
  });

  it('其他错误返回 502，不暴露原文', async () => {
    const { status, body } = await envelope(new KnowledgeEngineError(500, 'boom'));
    expect(status).toBe(502);
    expect(body).toMatchObject({ code: 50001, message: '知识库服务暂不可用' });
  });
});
