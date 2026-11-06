import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BubbleItemType, Welcome } from '@ant-design/x';
import BubbleList from '@ant-design/x/es/bubble/BubbleList';
import type { BubbleListRef } from '@ant-design/x/es/bubble/interface';
import { useChat, type Chat as ChatInstance } from '@ai-sdk/react';
import type { UIMessage } from 'ai';
import { CommentOutlined, DownOutlined } from '@ant-design/icons';
import { Button, Typography } from 'antd';
import { getUserLocation } from '@/lib/client/user-location';
import { resolveActiveSkillIds } from '@/lib/skills/context';
import AiBubbleContent from './AiBubbleContent';
import AiBubbleFooter from './AiBubbleFooter';
import ChatSender from './ChatSender';
import MessageCopyButton from './MessageCopyButton';
import UserBubbleContent from './UserBubbleContent';
import UserMessageAnchor, { type UserMessageAnchorHandle } from './UserMessageAnchor';
import styles from './Chat.module.css';
import { AWAITING_ASSISTANT_BUBBLE_KEY, bubbleRole, CHAT_ROOT_ATTR } from './constants';
import { getPartsText, isMessageStopped, isNearBottom, submitChatMessage } from './utils';
import type { ModelRuntimeSettings } from '@/app/api/chat/_shared/chat-settings';

type ChatProps = {
  chat: ChatInstance<UIMessage>;
  isDraft?: boolean;
  onFirstMessageSent?: () => void;
};

export default function Chat({ chat, isDraft = false, onFirstMessageSent }: ChatProps) {
  const id = chat.id;
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  // 修复：激活 skill 集合作为会话上下文——挂载时从历史（messages.data 已落盘 metadata.skillIds）恢复，
  // 刷新后 Tags 仍显示；chat 切换靠 key remount 自然重置
  const [activeSkillIds, setActiveSkillIds] = useState<string[]>(
    () => resolveActiveSkillIds(chat.messages) ?? [],
  );
  const chatRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<BubbleListRef>(null);
  const anchorRef = useRef<UserMessageAnchorHandle>(null);
  const sentOnceRef = useRef(false);

  const { messages, sendMessage, status, stop } = useChat({
    chat,
    throttle: 100,
  });

  // 进页后台预取定位（浏览器原生授权）；提交只读缓存，避免 await 阻塞发送
  useEffect(() => {
    void getUserLocation();
  }, []);

  const hasUserMessage = messages.some((message) => message.role === 'user');

  // 修复：草稿首条发送后等到服务端开始流式（saveChat 已提交）再导航 /chat/[id]，
  // 否则乐观 replace 与 saveChat 竞态：带大附件时 POST 体大、服务端解析慢，页面先到
  // → chatExists 为 false → 404；刷新后落库完成才正常。hasUserMessage 确认已发送，
  // status streaming/ready 确认服务端已开始流式（saveChat 必已 await 提交）。
  useEffect(() => {
    if (!isDraft || sentOnceRef.current || !hasUserMessage) return;
    if (status === 'streaming' || status === 'ready') {
      sentOnceRef.current = true;
      onFirstMessageSent?.();
    }
  }, [hasUserMessage, status, isDraft, onFirstMessageSent]);

  const loading = status === 'submitted' || status === 'streaming';

  const handleCancel = useCallback(() => {
    stop();
  }, [stop]);

  const bubbleItems = useMemo<BubbleItemType[]>(() => {
    // 修复：loading 延续到有可见 text/reasoning，避免 submitted→streaming 首包空 parts 时的真空期
    const isAwaitingAi = status === 'submitted' || status === 'streaming';

    const items = messages.map((message, index) => {
      const isLast = index === messages.length - 1;
      const isAi = message.role !== 'user';
      const streaming = isAi && isLast && status === 'streaming';
      const text = getPartsText(message, 'text');
      const reasoning = isAi ? getPartsText(message, 'reasoning') : '';
      const hasVisibleAiContent = Boolean(text || reasoning);
      // 未完成中断才展示「已停止」；完整成功回答不提示
      const stopped = isAi && !streaming && isMessageStopped(message);
      const bubbleLoading = isAwaitingAi && isAi && isLast && !hasVisibleAiContent;

      return {
        key: message.id,
        role: isAi ? ('ai' as const) : ('user' as const),
        content: isAi ? (
          <AiBubbleContent streaming={streaming} stopped={stopped} messageParts={message.parts} />
        ) : (
          <UserBubbleContent messageId={message.id} text={text} parts={message.parts} />
        ),
        streaming,
        loading: bubbleLoading,
        classNames: {
          body: isAi ? styles.aiBubbleBody : undefined,
        },
        footer: isAi ? (
          <AiBubbleFooter
            messageId={message.id}
            text={text}
            streaming={streaming}
            stopped={stopped}
            messageParts={message.parts}
          />
        ) : text.trim() ? (
          <div className={styles.userFooter}>
            <MessageCopyButton text={text} />
          </div>
        ) : null,
      };
    });

    const lastMessage = messages.at(-1);
    // submitted 阶段 SDK 尚未追加 assistant 消息，占位气泡承载 loading
    if (isAwaitingAi && lastMessage?.role === 'user') {
      items.push({
        key: AWAITING_ASSISTANT_BUBBLE_KEY,
        role: 'ai' as const,
        content: <AiBubbleContent streaming={false} messageParts={[]} />,
        streaming: false,
        loading: true,
        classNames: {
          body: styles.aiBubbleBody,
        },
        footer: null,
      });
    }

    return items;
  }, [messages, status]);

  const hasMessages = messages.length > 0;

  // 修复：composer 绝对定位浮在消息区上，须动态测高写入 --composer-height；勿再写死 148px
  useLayoutEffect(() => {
    if (!hasMessages) return;

    const chatEl = chatRef.current;
    const composerEl = composerRef.current;
    if (!chatEl || !composerEl) return;

    const syncComposerHeight = () => {
      chatEl.style.setProperty('--composer-height', `${composerEl.offsetHeight}px`);
    };

    syncComposerHeight();
    const observer = new ResizeObserver(syncComposerHeight);
    observer.observe(composerEl);
    return () => observer.disconnect();
  }, [hasMessages]);

  const handleSend = ({
    text,
    files,
    settings,
  }: {
    text: string;
    files?: FileList;
    settings: ModelRuntimeSettings;
  }) => {
    anchorRef.current?.clearSpacer();
    submitChatMessage({
      text,
      files,
      skillIds: activeSkillIds,
      showScrollBottom,
      listRef,
      settings,
      sendMessage,
    });
  };

  const senderProps = {
    id,
    loading,
    isDraft,
    activeSkillIds,
    onSkillChange: setActiveSkillIds,
    onCancel: handleCancel,
    onSend: handleSend,
  };

  return (
    <div ref={chatRef} className={styles.chat} {...{ [CHAT_ROOT_ATTR]: '' }}>
      {hasMessages ? (
        <>
          <div className={styles.messages}>
            <BubbleList
              ref={listRef}
              className={styles.bubbleList}
              items={bubbleItems}
              role={bubbleRole}
              autoScroll
              onScroll={(event) => {
                setShowScrollBottom(!isNearBottom(event.currentTarget));
              }}
            />
            {showScrollBottom ? (
              <Button
                className={styles.scrollBottom}
                shape="round"
                icon={<DownOutlined />}
                aria-label="滚动到底部"
                onClick={() => {
                  anchorRef.current?.clearSpacer();
                  listRef.current?.scrollTo({ top: 'bottom', behavior: 'smooth' });
                  setShowScrollBottom(false);
                }}
              />
            ) : null}
          </div>

          <div ref={composerRef} className={styles.composer}>
            <ChatSender {...senderProps} />

            <Typography.Text type="secondary" className={styles.disclaimer}>
              内容由 AI 生成，请仔细甄别
            </Typography.Text>
          </div>
          <UserMessageAnchor
            ref={anchorRef}
            messages={messages}
            chatRef={chatRef}
            composerRef={composerRef}
          />
        </>
      ) : (
        <div className={styles.emptyStage}>
          <Welcome
            variant="borderless"
            icon={<CommentOutlined style={{ fontSize: 32 }} />}
            title="开始对话"
            description="凡域，您的私人智能助手，对话只留在这台电脑上。"
          />
          <ChatSender {...senderProps} />
        </div>
      )}
    </div>
  );
}
