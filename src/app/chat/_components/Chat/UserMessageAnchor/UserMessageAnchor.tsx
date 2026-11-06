import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
  type RefObject,
} from 'react';
import type { UIMessage } from 'ai';
import { TICK_RAIL_SHORT_LEAD } from './constants';
import { useShortViewport } from './hooks/useShortViewport';
import { useUserMessageAnchor } from './hooks/useUserMessageAnchor';
import { easeTickRailScroll, resolveTickRailScrollTop, tickRailScrollDuration } from './utils';
import styles from './UserMessageAnchor.module.css';

export type UserMessageAnchorHandle = {
  /** 去掉为滚到上沿临时加的底部空白。回到底部或发送前调用 */
  clearSpacer: () => void;
};

type UserMessageAnchorProps = {
  ref?: Ref<UserMessageAnchorHandle>;
  messages: readonly UIMessage[];
  chatRef: RefObject<HTMLDivElement | null>;
  composerRef: RefObject<HTMLDivElement | null>;
};

/**
 * 贴在对话视口右缘的用户消息锚点。
 * 默认只露出短横线；指针移入展开文案，离开收回。点击整行滚到对应消息。
 * 收起时高亮贴在可视区首尾，会让出一条，把相邻刻度露出来。
 * 矮屏改为高亮留在上方，后面的刻度向下铺开。切换和滚动都带过渡。
 */
export default function UserMessageAnchor({
  ref,
  messages,
  chatRef,
  composerRef,
}: UserMessageAnchorProps) {
  const { items, activeId, scrollToId, clearSpacer } = useUserMessageAnchor({
    messages,
    chatRef,
    composerRef,
  });
  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const expanded = hover || focusWithin;
  const cardRef = useRef<HTMLElement>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());
  const positionedRef = useRef(false);
  const activeIndex = activeId == null ? -1 : items.findIndex((item) => item.id === activeId);
  const shortViewport = useShortViewport();

  useImperativeHandle(ref, () => ({ clearSpacer }), [clearSpacer]);

  useLayoutEffect(() => {
    if (expanded || activeIndex < 0) return;
    const card = cardRef.current;
    const row = activeId ? rowRefs.current.get(activeId) : undefined;
    if (!card || !row) return;
    const cardRect = card.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (card.clientHeight <= 0 || rowRect.height <= 0) return;
    // scrollTop 与视口位移对消，得到行在滚动内容里的顶边
    const rowTop = rowRect.top - cardRect.top + card.scrollTop;
    const next = resolveTickRailScrollTop({
      scrollTop: card.scrollTop,
      clientHeight: card.clientHeight,
      scrollHeight: card.scrollHeight,
      rowTop,
      rowHeight: rowRect.height,
      hasBefore: activeIndex > 0,
      hasAfter: activeIndex < items.length - 1,
      leadRows: shortViewport ? TICK_RAIL_SHORT_LEAD : undefined,
    });
    const distance = next - card.scrollTop;
    if (Math.abs(distance) < 1) {
      positionedRef.current = true;
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!positionedRef.current || reduced) {
      card.scrollTop = next;
      positionedRef.current = true;
      return;
    }

    const from = card.scrollTop;
    const duration = tickRailScrollDuration(distance);
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      card.scrollTop = from + distance * easeTickRailScroll(progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [activeId, activeIndex, expanded, items.length, shortViewport]);

  if (items.length === 0) return null;

  return (
    <div className={styles.host}>
      <nav
        ref={cardRef}
        className={expanded ? `${styles.card} ${styles.cardExpanded}` : styles.card}
        aria-label="用户消息"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setFocusWithin(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocusWithin(false);
          }
        }}
      >
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(node) => {
                if (node) rowRefs.current.set(item.id, node);
                else rowRefs.current.delete(item.id);
              }}
              type="button"
              className={active ? `${styles.row} ${styles.rowActive}` : styles.row}
              title={item.label}
              aria-current={active ? 'location' : undefined}
              tabIndex={expanded || active ? 0 : -1}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => scrollToId(item.id)}
            >
              <span className={styles.label}>{item.label}</span>
              <span className={styles.tick} aria-hidden="true">
                <span
                  className={active ? `${styles.tickBar} ${styles.tickBarActive}` : styles.tickBar}
                />
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
