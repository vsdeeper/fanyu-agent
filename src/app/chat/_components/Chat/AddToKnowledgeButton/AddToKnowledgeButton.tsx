import { useState } from 'react';
import { BookFilled, BookOutlined } from '@ant-design/icons';
import { App, Button, Tooltip } from 'antd';
import { ApiClientError, apiPost } from '@/lib/client/api-client';
import {
  KNOWLEDGE_API_PATH,
  KNOWLEDGE_ENTRY_EDITED_CODE,
} from '@/app/api/knowledge/_shared/constants';
import type { AddToKnowledgeResult } from '@/app/api/knowledge/_shared/types';
import { useChatSettingsStore } from '@/stores/chat-settings';
import { OVERWRITE_CONFIRM_CONTENT, OVERWRITE_CONFIRM_TITLE } from './constants';
import styles from './AddToKnowledgeButton.module.css';

export type AddToKnowledgeButtonProps = {
  chatId: string;
  messageId: string;
};

/**
 * 把这条助手消息连同生成的图片、文档存进知识库；再次点击会用最新内容更新同一条目。
 * 条目在知识库里改过时，先确认再覆盖。对话设置齐全时一并发送，供服务端用模型概括标题。
 */
export default function AddToKnowledgeButton({ chatId, messageId }: AddToKnowledgeButtonProps) {
  const { message, modal } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleAdd(overwrite = false) {
    if (saving) return;
    setSaving(true);
    try {
      const { chatSettings, providerConfigs } = useChatSettingsStore.getState();
      const settings = chatSettings ? { ...chatSettings, providerConfigs } : undefined;
      const result = await apiPost<AddToKnowledgeResult>(
        KNOWLEDGE_API_PATH,
        { chatId, messageId, overwrite, settings },
        { silent: true },
      );
      setSaved(true);
      message.success(result.created ? '已添加到知识库' : '知识库条目已更新');
    } catch (err) {
      if (err instanceof ApiClientError && err.code === KNOWLEDGE_ENTRY_EDITED_CODE) {
        modal.confirm({
          title: OVERWRITE_CONFIRM_TITLE,
          content: OVERWRITE_CONFIRM_CONTENT,
          okText: '覆盖',
          cancelText: '取消',
          okButtonProps: { danger: true },
          onOk: () => handleAdd(true),
        });
        return;
      }
      message.error(err instanceof ApiClientError ? err.message : '请求失败，请稍后重试');
    } finally {
      setSaving(false);
    }
  }

  const label = saved ? '已添加到知识库，再次点击会更新' : '添加到知识库';

  return (
    <Tooltip title={label}>
      <Button
        className={saved ? styles.saved : styles.button}
        type="text"
        shape="circle"
        loading={saving}
        icon={saved ? <BookFilled /> : <BookOutlined />}
        aria-label={label}
        onClick={() => {
          void handleAdd();
        }}
      />
    </Tooltip>
  );
}
