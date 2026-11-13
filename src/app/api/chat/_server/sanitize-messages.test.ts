import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UIMessage } from 'ai';

vi.mock('server-only', () => ({}));

const convertToMarkdown = vi.hoisted(() =>
  vi.fn(async () => ({ value: '# 文档标题', messages: [] })),
);

vi.mock('mammoth', () => ({
  default: { convertToMarkdown },
}));

import {
  finalizeIncompleteToolParts,
  markLastAssistantStopped,
  sanitizeFilePartsForModel,
} from './sanitize-messages';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function user(parts: UIMessage['parts'], id = 'u1'): UIMessage {
  return { id, role: 'user', parts };
}

function textPart(text: string) {
  return { type: 'text' as const, text };
}

function filePart(mediaType: string, url: string, filename?: string) {
  return {
    type: 'file' as const,
    mediaType,
    url,
    ...(filename ? { filename } : {}),
  };
}

function dataUrl(mediaType: string, text: string): string {
  return `data:${mediaType};base64,${Buffer.from(text, 'utf8').toString('base64')}`;
}

describe('finalizeIncompleteToolParts', () => {
  it('非助手消息和已完成工具保持原样', () => {
    const userMessage = user([textPart('你好')]);
    const done = {
      id: 'a1',
      role: 'assistant' as const,
      parts: [
        {
          type: 'tool-generate_image' as const,
          toolCallId: 'call-done',
          state: 'output-available' as const,
          input: { prompt: '猫' },
          output: { ok: true },
        },
      ],
    } as UIMessage;

    expect(finalizeIncompleteToolParts([userMessage])[0]).toBe(userMessage);
    expect(finalizeIncompleteToolParts([done])[0]).toBe(done);
  });

  it('未完成的生图和其它工具收成失败结果并标停止', () => {
    const message = {
      id: 'a1',
      role: 'assistant',
      parts: [
        textPart('先说明一下'),
        {
          type: 'tool-generate_image',
          toolCallId: 'call-image',
          state: 'input-streaming',
          input: { prompt: '猫' },
        },
        {
          type: 'tool-web_search',
          toolCallId: 'call-search',
          state: 'input-available',
          input: { query: '茶' },
        },
      ],
    } as UIMessage;

    const [next] = finalizeIncompleteToolParts([message]);
    expect(next).not.toBe(message);
    expect(next?.parts?.[0]).toEqual(textPart('先说明一下'));
    expect(next?.parts?.[1]).toMatchObject({
      state: 'output-available',
      input: { prompt: '猫' },
      output: { ok: false, error: '生成已中断' },
    });
    expect(next?.parts?.[2]).toMatchObject({
      state: 'output-available',
      output: { ok: false, error: '已中断' },
    });
    expect(next?.metadata).toEqual({ stopped: true });
  });
});

describe('markLastAssistantStopped', () => {
  it('末条不是助手或正文已完成时不改', () => {
    const userMessage = user([textPart('你好')]);
    const users = [userMessage];
    expect(markLastAssistantStopped(users)).toBe(users);

    const done = {
      id: 'a1',
      role: 'assistant' as const,
      parts: [{ type: 'text' as const, text: '答完了', state: 'done' as const }],
    };
    const finished = [done];
    expect(markLastAssistantStopped(finished)).toBe(finished);
  });

  it('空正文或未完成正文标成已停止，已标记的不再包一层', () => {
    const empty = {
      id: 'a-empty',
      role: 'assistant' as const,
      parts: [] as UIMessage['parts'],
    };
    const markedEmpty = markLastAssistantStopped([empty]);
    expect(markedEmpty[0]?.metadata).toEqual({ stopped: true });

    const streaming = {
      id: 'a-stream',
      role: 'assistant' as const,
      metadata: { foo: 'bar' },
      parts: [{ type: 'text' as const, text: '半截', state: 'streaming' as const }],
    };
    const marked = markLastAssistantStopped([streaming]);
    expect(marked[0]?.metadata).toEqual({ foo: 'bar', stopped: true });

    const stopped = {
      id: 'a-stopped',
      role: 'assistant' as const,
      metadata: { stopped: true, foo: 'bar' },
      parts: [{ type: 'text' as const, text: '', state: 'streaming' as const }],
    };
    const same = [stopped];
    expect(markLastAssistantStopped(same)).toBe(same);
  });
});

describe('sanitizeFilePartsForModel', () => {
  beforeEach(() => {
    convertToMarkdown.mockReset();
    convertToMarkdown.mockResolvedValue({ value: '# 文档标题', messages: [] });
  });

  it('没有附件的消息原样返回', async () => {
    const empty = user([]);
    const bare = { id: 'u0', role: 'user' as const } as UIMessage;
    const [emptyOut, bareOut] = await sanitizeFilePartsForModel([empty, bare]);
    expect(emptyOut).toBe(empty);
    expect(bareOut).toBe(bare);
  });

  it('文本和 markdown 附件解码成正文，文件名保留', async () => {
    const message = user([
      filePart('text/plain', dataUrl('text/plain', '你好'), '笔记.txt'),
      filePart('text/markdown', dataUrl('text/markdown', '# hi'), '说明.md'),
    ]);
    const [next] = await sanitizeFilePartsForModel([message]);
    expect(next?.parts).toEqual([
      { type: 'text', text: '附件「笔记.txt」：\n你好' },
      { type: 'text', text: '附件「说明.md」：\n# hi' },
    ]);
  });

  it('docx 转成 markdown，解析失败则丢掉该附件', async () => {
    const ok = user([filePart(DOCX, dataUrl(DOCX, 'binary'), '稿.docx'), textPart('请看')]);
    const [converted] = await sanitizeFilePartsForModel([ok]);
    expect(convertToMarkdown).toHaveBeenCalled();
    expect(converted?.parts).toEqual([
      { type: 'text', text: '附件「稿.docx」：\n# 文档标题' },
      textPart('请看'),
    ]);

    convertToMarkdown.mockRejectedValueOnce(new Error('损坏'));
    const broken = user([filePart(DOCX, dataUrl(DOCX, 'bad'), '坏.docx'), textPart('还在')]);
    const [dropped] = await sanitizeFilePartsForModel([broken]);
    expect(dropped?.parts).toEqual([textPart('还在')]);
  });

  it('pdf 保留，不支持的二进制和损坏的文本被剔除', async () => {
    const pdf = filePart('application/pdf', dataUrl('application/pdf', '%PDF'), 'a.pdf');
    const word = filePart('application/msword', dataUrl('application/msword', 'doc'), 'a.doc');
    const corrupt = filePart('text/plain', 'data:text/plain,%E0%A4%A');
    const message = user([pdf, word, corrupt, textPart('说明')]);
    const [next] = await sanitizeFilePartsForModel([message]);
    expect(next?.parts).toEqual([pdf, textPart('说明')]);
  });

  it('非 data URL 的文件原样保留', async () => {
    const remote = filePart('image/png', 'https://example.test/a.png', 'a.png');
    const message = user([remote]);
    const [next] = await sanitizeFilePartsForModel([message], { acceptsImageInput: false });
    expect(next?.parts).toEqual([remote]);
  });

  it('主模型能看图时只保留最新一轮图片像素', async () => {
    const oldImage = filePart('image/png', 'data:image/png;base64,OLDPIXEL', 'old.png');
    const latest = filePart('image/png', 'data:image/png;base64,NEWPIXEL', 'new.png');
    const messages = [user([oldImage], 'old'), user([textPart('看这张'), latest], 'new')];
    const next = await sanitizeFilePartsForModel(messages, { acceptsImageInput: true });
    expect(next[0]?.parts?.[0]).toMatchObject({ type: 'text' });
    expect(JSON.stringify(next[0]?.parts)).not.toContain('OLDPIXEL');
    expect(String((next[0]?.parts?.[0] as { text: string }).text)).toContain('历史消息含图片附件');
    expect(String((next[0]?.parts?.[0] as { text: string }).text)).not.toContain(
      'pastedImageIndexes',
    );
    expect(next[1]?.parts?.[1]).toBe(latest);
  });

  it('主模型不看图时最新一轮图片改成占位，多张带序号', async () => {
    const first = filePart('image/png', 'data:image/png;base64,PIXEL1', 'a.png');
    const second = filePart('image/png', 'data:image/png;base64,PIXEL2', 'b.png');
    const [next] = await sanitizeFilePartsForModel([user([first, second])], {
      acceptsImageInput: false,
    });
    const texts = (next?.parts ?? []).map((part) => ('text' in part ? part.text : ''));
    expect(texts.join('\n')).toContain('本轮含图片附件（第 1/2 张）「a.png」');
    expect(texts.join('\n')).toContain('第 2/2 张');
    expect(texts.join('\n')).toContain('pastedImageIndexes');
    expect(texts.join('\n')).not.toContain('PIXEL1');
    expect(texts.join('\n')).not.toContain('PIXEL2');
  });
});
