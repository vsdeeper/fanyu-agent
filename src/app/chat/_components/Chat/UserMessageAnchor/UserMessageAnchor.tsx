import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
import type { UIMessage } from 'ai';
import { useUserMessageAnchor } from './hooks/useUserMessageAnchor';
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

  useImperativeHandle(ref, () => ({ clearSpacer }), [clearSpacer]);

  useEffect(() => {
    if (expanded) return;
    const card = cardRef.current;
    const row = activeId ? rowRefs.current.get(activeId) : undefined;
    if (!card || !row) return;
    const cardRect = card.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < cardRect.top) {
      card.scrollTop -= cardRect.top - rowRect.top;
    } else if (rowRect.bottom > cardRect.bottom) {
      card.scrollTop += rowRect.bottom - cardRect.bottom;
    }
  }, [activeId, expanded]);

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
