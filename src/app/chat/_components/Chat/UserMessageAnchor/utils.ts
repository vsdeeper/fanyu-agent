import type { UIMessage } from 'ai';
import { formatSkillTagLabel } from '@/lib/skills/format-tag-label';
import { parseSkillTokensInText } from '@/lib/skills/parse-tokens';
import { getPartsText } from '../utils';
import {
  TICK_RAIL_EDGE_CONTEXT,
  TICK_RAIL_SCROLL_MAX_MS,
  TICK_RAIL_SCROLL_MIN_MS,
  USER_ANCHOR_BOTTOM_GAP,
  USER_ANCHOR_TOP_GAP,
} from './constants';

export type UserMessageAnchorItem = {
  id: string;
  /** 单行预览，过长由样式截断 */
  label: string;
};

export type VerticalSpan = {
  top: number;
  bottom: number;
};

export type TickRailScrollMetrics = {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  /** 高亮行顶边相对滚动内容顶边 */
  rowTop: number;
  rowHeight: number;
  /** 高亮行前面还有刻度 */
  hasBefore: boolean;
  /** 高亮行后面还有刻度 */
  hasAfter: boolean;
  /**
   * 矮屏时高亮行上方保留的条数。设置后不再贴边让一位，
   * 而是把高亮留在顶部附近，后面的刻度铺满其余高度。
   */
  leadRows?: number;
};

type AnchorScrollMetrics = {
  /** 当前 scrollTop。倒序容器贴底约为 0，往上为负 */
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  /** 气泡顶边相对滚动容器顶边，向下为正 */
  elementOffset: number;
  elementHeight: number;
  /** 底部输入区盖住的高度 */
  composerHeight: number;
  topGap?: number;
  bottomGap?: number;
};

/**
 * 只收集当前会话的用户消息，并做成锚点上的单行文案。
 * skill 令牌显示成气泡里的名称；没有正文时用附件名或「图片 / 附件」。
 */
export function buildUserMessageAnchorItems(
  messages: readonly UIMessage[],
): UserMessageAnchorItem[] {
  const items: UserMessageAnchorItem[] = [];
  for (const message of messages) {
    if (message.role !== 'user') continue;
    items.push({ id: message.id, label: userMessageAnchorLabel(message) });
  }
  return items;
}

/**
 * 当前大致读到的用户消息下标。
 * 与可视区相交的取最靠近上沿的一条；都在上方取最后一条，都在下方取第一条。
 */
export function resolveActiveAnchorIndex(
  spans: readonly VerticalSpan[],
  viewTop: number,
  viewBottom: number,
): number {
  if (spans.length === 0) return -1;

  let topmostVisible = -1;
  for (let index = 0; index < spans.length; index += 1) {
    const span = spans[index];
    const intersects = span.bottom > viewTop && span.top < viewBottom;
    if (!intersects) continue;
    if (topmostVisible === -1 || span.top < spans[topmostVisible].top) {
      topmostVisible = index;
    }
  }
  if (topmostVisible !== -1) return topmostVisible;

  let lastAbove = -1;
  for (let index = 0; index < spans.length; index += 1) {
    if (spans[index].top < viewTop) lastAbove = index;
  }
  return lastAbove === -1 ? 0 : lastAbove;
}

/** 刻度滚动的缓动。progress 取 0–1，先快后慢，方便看清刻度被追加进来 */
export function easeTickRailScroll(progress: number): number {
  const t = Math.min(1, Math.max(0, progress));
  return 1 - (1 - t) ** 3;
}

/** 按滚动距离给出过渡时长，短距离也保留一段能看出来的时间 */
export function tickRailScrollDuration(distance: number): number {
  return Math.min(
    TICK_RAIL_SCROLL_MAX_MS,
    Math.max(TICK_RAIL_SCROLL_MIN_MS, Math.round(Math.abs(distance) * 1.4)),
  );
}

/**
 * 刻度条跟随高亮行的 scrollTop。
 * 普通高度先保证高亮行完整可见，贴在首尾时再让出相邻一条。
 * 矮屏传入 leadRows 时，把高亮留在顶部附近，后面的刻度铺满其余高度。
 * 视口放不下让位时，只保证高亮行完整可见。
 */
export function resolveTickRailScrollTop(metrics: TickRailScrollMetrics): number {
  if (metrics.clientHeight <= 0 || metrics.rowHeight <= 0) return metrics.scrollTop;

  const maxScroll = Math.max(0, metrics.scrollHeight - metrics.clientHeight);
  if (metrics.leadRows != null) {
    if (!metrics.hasBefore) return 0;
    const lead = metrics.rowHeight * Math.max(0, metrics.leadRows);
    return clampTickRailScroll(metrics.rowTop - lead, maxScroll);
  }

  const rowBottom = metrics.rowTop + metrics.rowHeight;
  let next = metrics.scrollTop;

  if (metrics.rowTop < next) {
    next = metrics.rowTop;
  } else if (rowBottom > next + metrics.clientHeight) {
    next = rowBottom - metrics.clientHeight;
  }

  const contextBefore = metrics.hasBefore ? metrics.rowHeight * TICK_RAIL_EDGE_CONTEXT : 0;
  const contextAfter = metrics.hasAfter ? metrics.rowHeight * TICK_RAIL_EDGE_CONTEXT : 0;
  const beforeDeficit = next - (metrics.rowTop - contextBefore);
  const afterDeficit = rowBottom + contextAfter - (next + metrics.clientHeight);

  if (beforeDeficit > afterDeficit && beforeDeficit > 0) {
    const candidate = metrics.rowTop - contextBefore;
    if (rowBottom <= candidate + metrics.clientHeight) next = candidate;
  } else if (afterDeficit > 0) {
    const candidate = rowBottom + contextAfter - metrics.clientHeight;
    if (metrics.rowTop >= candidate) next = candidate;
  }

  return clampTickRailScroll(next, maxScroll);
}

function clampTickRailScroll(value: number, maxScroll: number): number {
  if (value < 0) return 0;
  if (value > maxScroll) return maxScroll;
  return value;
}

/**
 * 把用户消息滚到可视区上沿附近。
 * 倒序容器里减小 scrollTop 会让内容下移，因此目标是 scrollTop + 气泡偏移 - 顶距。
 * 结果大于 0 时说明已经贴底、消息还在下半区，需要补底部空白才能抬到上沿；
 * 小于最小 scrollTop 时同样补空白。extraSpacer 为 0 时 scrollTop 可直接使用。
 * 消息放得下时缩小顶距，避免底边被输入区挡住；高于可视区时仍贴上沿。
 */
export function resolveAnchorScrollTop(metrics: AnchorScrollMetrics): {
  scrollTop: number;
  extraSpacer: number;
} {
  const gap = resolveFittingTopGap(metrics);
  const unclamped = metrics.scrollTop + metrics.elementOffset - gap;
  const min = Math.min(0, metrics.clientHeight - metrics.scrollHeight);
  if (unclamped > 0) {
    return { scrollTop: 0, extraSpacer: Math.ceil(unclamped) };
  }
  if (unclamped < min) {
    return { scrollTop: min, extraSpacer: Math.ceil(min - unclamped) };
  }
  return { scrollTop: unclamped, extraSpacer: 0 };
}

/** 贴顶间距；消息较短且会被输入区挡住时缩小，使底边刚好落在输入区之上 */
function resolveFittingTopGap(metrics: AnchorScrollMetrics): number {
  const topGap = metrics.topGap ?? USER_ANCHOR_TOP_GAP;
  const bottomGap = metrics.bottomGap ?? USER_ANCHOR_BOTTOM_GAP;
  const visible = Math.max(0, metrics.clientHeight - metrics.composerHeight - bottomGap);
  if (metrics.elementHeight + topGap > visible && metrics.elementHeight <= visible) {
    return Math.max(0, visible - metrics.elementHeight);
  }
  return topGap;
}

function userMessageAnchorLabel(message: UIMessage): string {
  const text = anchorTextLabel(getPartsText(message, 'text'));
  if (text) return text;
  return attachmentLabel(message);
}

/** 把 /skill 换成气泡同款名称，并压成一行 */
function anchorTextLabel(text: string): string {
  if (!text) return '';
  const flat = parseSkillTokensInText(text)
    .map((segment) => (segment.type === 'text' ? segment.value : formatSkillTagLabel(segment)))
    .join('');
  return flat.replace(/\s+/g, ' ').trim();
}

function attachmentLabel(message: UIMessage): string {
  const names: string[] = [];
  let files = 0;
  let images = 0;
  for (const part of message.parts ?? []) {
    if (part.type !== 'file') continue;
    files += 1;
    const mediaType =
      'mediaType' in part && typeof part.mediaType === 'string' ? part.mediaType : '';
    if (mediaType.startsWith('image/')) images += 1;
    const filename =
      'filename' in part && typeof part.filename === 'string' ? part.filename.trim() : '';
    if (filename) names.push(filename);
  }
  if (names.length > 0) return names.join('、');
  if (files === 0) return '用户消息';
  if (images === files) return '图片';
  return '附件';
}
