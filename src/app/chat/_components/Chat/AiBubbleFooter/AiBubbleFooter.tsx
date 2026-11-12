import { useMemo } from 'react';
import { Typography } from 'antd';
import AddToKnowledgeButton from '../AddToKnowledgeButton';
import MessageCopyButton from '../MessageCopyButton';
import SourceBar from '../AiBubbleContent/SourceBar';
import { getSourceItems, stripReferenceSection } from '../AiBubbleContent/utils';
import type { MessagePart } from '../AiBubbleContent/utils';
import { hasSavedAttachment } from './utils';
import styles from './AiBubbleFooter.module.css';

export type AiBubbleFooterProps = {
  messageId: string;
  /** 草稿会话还没落库时不传，不显示「添加到知识库」 */
  chatId?: string;
  text: string;
  streaming: boolean;
  stopped: boolean;
  messageParts: ReadonlyArray<MessagePart> | undefined;
};

/** 助手气泡 footer：复制、添加到知识库、参考来源；可选「已停止」提示。 */
export default function AiBubbleFooter({
  messageId,
  chatId,
  text,
  streaming,
  stopped,
  messageParts,
}: AiBubbleFooterProps) {
  const sourceItems = useMemo(() => getSourceItems(messageParts, text), [messageParts, text]);
  const copyText = useMemo(() => stripReferenceSection(text), [text]);
  const showSourceBar = sourceItems.length > 0 && !streaming;
  const showCopy = Boolean(copyText.trim()) && !streaming;
  const showKnowledge =
    Boolean(chatId) && !streaming && (showCopy || hasSavedAttachment(messageParts));

  if (!showCopy && !showKnowledge && !showSourceBar && !stopped) return null;

  return (
    <div className={styles.footer}>
      {showSourceBar ? <SourceBar messageId={messageId} items={sourceItems} /> : null}
      {showCopy || showKnowledge ? (
        <div className={styles.actions}>
          {showCopy ? <MessageCopyButton text={copyText} /> : null}
          {showKnowledge && chatId ? (
            <AddToKnowledgeButton chatId={chatId} messageId={messageId} />
          ) : null}
        </div>
      ) : null}
      {stopped ? (
        <Typography.Text type="secondary" className={styles.stoppedHint}>
          这条消息已停止
        </Typography.Text>
      ) : null}
    </div>
  );
}
