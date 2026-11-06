import { useCallback, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { UIMessage } from 'ai';
import { CHAT_ROOT_ATTR, USER_MESSAGE_ANCHOR_ATTR } from '../../constants';
import { isNearBottom } from '../../utils';
import { ANCHOR_SCROLL_SPACER_VAR } from '../constants';
import {
  buildUserMessageAnchorItems,
  resolveActiveAnchorIndex,
  resolveAnchorScrollTop,
  type UserMessageAnchorItem,
} from '../utils';

type UseUserMessageAnchorParams = {
  messages: readonly UIMessage[];
  chatRef: RefObject<HTMLDivElement | null>;
  composerRef: RefObject<HTMLDivElement | null>;
};

/**
 * 用户消息锚点的列表、当前阅读条，以及滚到某一条。
 * 消息列表是倒序滚动，按气泡相对视口的位移改 scrollTop。
 * 贴底时末尾几条抬不到上沿，就临时加底部空白；贴底或点「回到底部」时清掉。
 */
export function useUserMessageAnchor({
  messages,
  chatRef,
  composerRef,
}: UseUserMessageAnchorParams): {
  items: UserMessageAnchorItem[];
  activeId: string | null;
  scrollToId: (id: string) => void;
  clearSpacer: () => void;
} {
  const items = useMemo(() => buildUserMessageAnchorItems(messages), [messages]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const anchoringRef = useRef(false);

  const clearSpacer = useCallback(() => {
    const chatEl = chatRoot(chatRef.current);
    if (!chatEl || readSpacer(chatEl) === 0) return;
    writeSpacer(chatEl, 0);
  }, [chatRef]);

  const scrollToId = useCallback(
    (id: string) => {
      const scrollBox = findScrollBox();
      const chatEl = chatRoot(chatRef.current);
      const bubble = scrollBox ? findUserBubble(scrollBox, id) : null;
      if (!scrollBox || !chatEl || !bubble) return;

      anchoringRef.current = true;
      const composerHeight = composerRef.current?.offsetHeight ?? 0;
      let plan = planScroll(scrollBox, bubble, composerHeight);
      if (plan.extraSpacer > 0) {
        writeSpacer(chatEl, readSpacer(chatEl) + plan.extraSpacer);
        void scrollBox.scrollHeight;
        plan = planScroll(scrollBox, bubble, composerHeight);
      }
      scrollBox.scrollTo({ top: plan.scrollTop, behavior: 'smooth' });

      const stop = () => {
        anchoringRef.current = false;
        scrollBox.removeEventListener('scrollend', stop);
      };
      scrollBox.addEventListener('scrollend', stop);
      window.setTimeout(stop, 900);
    },
    [chatRef, composerRef],
  );

  useLayoutEffect(() => {
    let frame = 0;
    let attempts = 0;
    let stopped = false;
    const bound: { box: HTMLElement | null } = { box: null };
    const observer = new ResizeObserver(() => schedule());

    const update = (scrollBox: HTMLElement) => {
      const composerHeight = composerRef.current?.offsetHeight ?? 0;
      const boxRect = scrollBox.getBoundingClientRect();
      const viewTop = boxRect.top;
      const viewBottom = Math.max(viewTop + 1, boxRect.bottom - composerHeight);
      const located = locateUserBubbles(scrollBox);
      const index = resolveActiveAnchorIndex(located.spans, viewTop, viewBottom);
      const next = index >= 0 ? (located.ids[index] ?? null) : null;
      setActiveId((prev) => (prev === next ? prev : next));

      const chatEl = chatRoot(chatRef.current);
      if (chatEl && !anchoringRef.current && readSpacer(chatEl) > 0 && isNearBottom(scrollBox)) {
        writeSpacer(chatEl, 0);
      }
    };

    const schedule = () => {
      if (stopped || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (stopped) return;
        if (!bound.box?.isConnected) {
          bound.box?.removeEventListener('scroll', schedule);
          observer.disconnect();
          const found = findScrollBox();
          attempts += 1;
          if (!found) {
            if (attempts < 60) schedule();
            return;
          }
          bound.box = found;
          found.addEventListener('scroll', schedule, { passive: true });
          observer.observe(found);
          const content = found.querySelector('.ant-bubble-list-scroll-content');
          if (content) observer.observe(content);
        }
        update(bound.box);
      });
    };

    schedule();
    return () => {
      stopped = true;
      if (frame) cancelAnimationFrame(frame);
      bound.box?.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [chatRef, composerRef]);

  return { items, activeId, scrollToId, clearSpacer };
}

function planScroll(scrollBox: HTMLElement, bubble: HTMLElement, composerHeight: number) {
  const boxRect = scrollBox.getBoundingClientRect();
  const elRect = bubble.getBoundingClientRect();
  return resolveAnchorScrollTop({
    scrollTop: scrollBox.scrollTop,
    scrollHeight: scrollBox.scrollHeight,
    clientHeight: scrollBox.clientHeight,
    elementOffset: elRect.top - boxRect.top,
    elementHeight: elRect.height,
    composerHeight,
  });
}

function chatRoot(fromRef: HTMLElement | null): HTMLElement | null {
  if (fromRef) return fromRef;
  const node = document.querySelector(`[${CHAT_ROOT_ATTR}]`);
  return node instanceof HTMLElement ? node : null;
}

function findScrollBox(): HTMLElement | null {
  const root = chatRoot(null);
  const node = root?.querySelector('.ant-bubble-list-scroll-box');
  return node instanceof HTMLElement ? node : null;
}

/** 按文档顺序读出用户气泡，供判断当前读到哪一条 */
function locateUserBubbles(scrollBox: HTMLElement): {
  ids: string[];
  spans: { top: number; bottom: number }[];
} {
  const ids: string[] = [];
  const spans: { top: number; bottom: number }[] = [];
  const nodes = scrollBox.querySelectorAll(`[${USER_MESSAGE_ANCHOR_ATTR}]`);
  nodes.forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    const id = node.getAttribute(USER_MESSAGE_ANCHOR_ATTR);
    if (!id) return;
    const bubble = node.closest('.ant-bubble');
    const el = bubble instanceof HTMLElement ? bubble : node;
    const rect = el.getBoundingClientRect();
    ids.push(id);
    spans.push({ top: rect.top, bottom: rect.bottom });
  });
  return { ids, spans };
}

function findUserBubble(scrollBox: HTMLElement, id: string): HTMLElement | null {
  const node = scrollBox.querySelector(`[${USER_MESSAGE_ANCHOR_ATTR}="${CSS.escape(id)}"]`);
  if (!(node instanceof HTMLElement)) return null;
  const bubble = node.closest('.ant-bubble');
  return bubble instanceof HTMLElement ? bubble : node;
}

function readSpacer(chatEl: HTMLElement): number {
  const raw = chatEl.style.getPropertyValue(ANCHOR_SCROLL_SPACER_VAR);
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : 0;
}

function writeSpacer(chatEl: HTMLElement, px: number): void {
  if (px <= 0) {
    chatEl.style.removeProperty(ANCHOR_SCROLL_SPACER_VAR);
    return;
  }
  chatEl.style.setProperty(ANCHOR_SCROLL_SPACER_VAR, `${px}px`);
}
