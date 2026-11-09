import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import {
  buildUserMessageAnchorItems,
  easeTickRailScroll,
  resolveActiveAnchorIndex,
  resolveAnchorScrollTop,
  resolveTickRailScrollTop,
  tickRailScrollDuration,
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

describe('resolveTickRailScrollTop', () => {
  const rowHeight = 26;

  it('高亮在中间且相邻刻度已露出时不滚动', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 26,
        clientHeight: 104,
        scrollHeight: 400,
        rowTop: 52,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(26);
  });

  it('高亮是可视区最后一条时，露出后面一条', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 0,
        clientHeight: 78,
        scrollHeight: 400,
        rowTop: 52,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(26);
  });

  it('高亮是可视区第一条时，露出前面一条', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 26,
        clientHeight: 78,
        scrollHeight: 400,
        rowTop: 26,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(0);
  });

  it('高亮被底边挡住时，滚进视口并露出后面一条', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 0,
        clientHeight: 200,
        scrollHeight: 600,
        rowTop: 400,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(252);
  });

  it('高亮被顶边挡住时，滚进视口并露出前面一条', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 100,
        clientHeight: 200,
        scrollHeight: 600,
        rowTop: 50,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(24);
  });

  it('已经是最后一条时不再向后让位', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 0,
        clientHeight: 100,
        scrollHeight: 300,
        rowTop: 268,
        rowHeight,
        hasBefore: true,
        hasAfter: false,
      }),
    ).toBe(194);
  });

  it('已经是第一条时不再向前让位', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 0,
        clientHeight: 100,
        scrollHeight: 300,
        rowTop: 6,
        rowHeight,
        hasBefore: false,
        hasAfter: true,
      }),
    ).toBe(0);
  });

  it('视口放不下让位时，只保证高亮行可见', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 0,
        clientHeight: 30,
        scrollHeight: 400,
        rowTop: 100,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(96);
  });

  it('矮屏把高亮留在顶部附近，后面的刻度铺在下方', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 200,
        clientHeight: 300,
        scrollHeight: 800,
        rowTop: 260,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
        leadRows: 2,
      }),
    ).toBe(208);
  });

  it('矮屏已经是第一条时贴在内容顶边', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 40,
        clientHeight: 300,
        scrollHeight: 800,
        rowTop: 6,
        rowHeight,
        hasBefore: false,
        hasAfter: true,
        leadRows: 2,
      }),
    ).toBe(0);
  });

  it('矮屏后面没有足够刻度时停在底部', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 0,
        clientHeight: 100,
        scrollHeight: 300,
        rowTop: 268,
        rowHeight,
        hasBefore: true,
        hasAfter: false,
        leadRows: 2,
      }),
    ).toBe(200);
  });

  it('向前让位超过内容顶边时停在 0', () => {
    expect(
      resolveTickRailScrollTop({
        scrollTop: 10,
        clientHeight: 200,
        scrollHeight: 400,
        rowTop: 10,
        rowHeight,
        hasBefore: true,
        hasAfter: true,
      }),
    ).toBe(0);
  });
});

describe('tick rail scroll motion', () => {
  it('短距离也保留一段能看清的时长', () => {
    expect(tickRailScrollDuration(26)).toBe(360);
    expect(tickRailScrollDuration(400)).toBe(480);
  });

  it('缓动从 0 走到 1', () => {
    expect(easeTickRailScroll(0)).toBe(0);
    expect(easeTickRailScroll(1)).toBe(1);
    expect(easeTickRailScroll(0.5)).toBeGreaterThan(0.5);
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
    ).toBe(-49194);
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
    ).toBe(-128);
  });

  it('下面的内容不够高时停在贴底，不补空白', () => {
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
    ).toBe(0);
  });

  it('向上超出可滚范围时停在最上，不补空白', () => {
    expect(
      resolveAnchorScrollTop({
        scrollTop: -1400,
        scrollHeight: 2000,
        clientHeight: 600,
        elementOffset: 0,
        elementHeight: 40,
        composerHeight: 0,
        topGap: 16,
        bottomGap: 12,
      }),
    ).toBe(-1400);
  });
});
