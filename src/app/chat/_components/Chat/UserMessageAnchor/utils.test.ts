import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import {
  buildUserMessageAnchorItems,
  resolveActiveAnchorIndex,
  resolveAnchorScrollTop,
} from './utils';

function user(id: string, text: string, parts?: UIMessage['parts']): UIMessage {
  return {
    id,
    role: 'user',
    parts: parts ?? [{ type: 'text', text }],
  };
}

describe('buildUserMessageAnchorItems', () => {
  it('只保留用户消息，并把正文压成一行', () => {
    const items = buildUserMessageAnchorItems([
      user('u1', '第一行\n第二行'),
      { id: 'a1', role: 'assistant', parts: [{ type: 'text', text: '回复' }] },
      user('u2', '  下一条  '),
    ]);
    expect(items).toEqual([
      { id: 'u1', label: '第一行 第二行' },
      { id: 'u2', label: '下一条' },
    ]);
  });

  it('可调用 skill 显示名称', () => {
    const items = buildUserMessageAnchorItems([user('u1', '/brandkit 出一张牌')]);
    expect(items[0]?.label).toBe('/品牌规范板 出一张牌');
  });

  it('没有正文时用附件名，图片没有文件名时显示图片', () => {
    const named = buildUserMessageAnchorItems([
      user('u1', '', [
        {
          type: 'file',
          mediaType: 'image/png',
          url: 'data:image/png;base64,xx',
          filename: '封面.png',
        },
      ]),
    ]);
    const image = buildUserMessageAnchorItems([
      user('u2', '   ', [
        { type: 'file', mediaType: 'image/png', url: 'data:image/png;base64,xx' },
      ]),
    ]);
    expect(named[0]?.label).toBe('封面.png');
    expect(image[0]?.label).toBe('图片');
  });
});

describe('resolveActiveAnchorIndex', () => {
  const spans = [
    { top: 0, bottom: 80 },
    { top: 400, bottom: 480 },
    { top: 900, bottom: 980 },
  ];

  it('相交时取最靠近上沿的一条', () => {
    expect(resolveActiveAnchorIndex(spans, 420, 800)).toBe(1);
    expect(resolveActiveAnchorIndex(spans, 20, 500)).toBe(0);
  });

  it('都在可视区上方时取最后一条', () => {
    expect(resolveActiveAnchorIndex(spans, 1200, 1600)).toBe(2);
  });

  it('都在可视区下方时取第一条', () => {
    expect(resolveActiveAnchorIndex(spans, -200, -20)).toBe(0);
  });

  it('没有消息时返回 -1', () => {
    expect(resolveActiveAnchorIndex([], 0, 100)).toBe(-1);
  });
});

describe('resolveAnchorScrollTop', () => {
  it('按视口位移把上方的消息贴到上沿', () => {
    expect(
      resolveAnchorScrollTop({
        scrollTop: 0,
        scrollHeight: 54890,
        clientHeight: 749,
        elementOffset: -49178,
        elementHeight: 126,
        composerHeight: 166,
      }),
    ).toEqual({ scrollTop: -49194, extraSpacer: 0 });
  });

  it('贴顶会被输入区挡住时缩小顶距', () => {
    expect(
      resolveAnchorScrollTop({
        scrollTop: -200,
        scrollHeight: 5000,
        clientHeight: 600,
        elementOffset: 80,
        elementHeight: 420,
        composerHeight: 160,
        topGap: 16,
        bottomGap: 12,
      }),
    ).toEqual({ scrollTop: -128, extraSpacer: 0 });
  });

  it('贴底且消息在下半区时，补空白才能抬到上沿', () => {
    expect(
      resolveAnchorScrollTop({
        scrollTop: 0,
        scrollHeight: 2000,
        clientHeight: 600,
        elementOffset: 400,
        elementHeight: 80,
        composerHeight: 160,
        topGap: 16,
        bottomGap: 12,
      }),
    ).toEqual({ scrollTop: 0, extraSpacer: 384 });
  });
});
