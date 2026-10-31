import { useRef, useState } from 'react';
import { App, Button, Divider, Popconfirm } from 'antd';

import type { ProviderCredential } from '@/app/api/chat/_shared/chat-settings';

import {
  COPY_BUTTON,
  COPY_FAILED,
  COPY_PROVIDERS_SUCCESS,
  PASTE_BUTTON,
  PASTE_CONFIRM_CANCEL,
  PASTE_CONFIRM_OK,
  PASTE_PROVIDERS_CONFIRM_DESCRIPTION,
  PASTE_EMPTY,
  PASTE_FAILED,
  copySuccess,
  pasteConfirmDescription,
  pasteConfirmTitle,
  pasteSuccess,
} from './constants';
import styles from './SettingsSectionClipboard.module.css';
import type { SettingsClipboardData, SettingsClipboardSection } from './types';
import { parseSettingsSectionPayload, serializeSettingsSection } from './utils';

type SettingsSectionClipboardProps<S extends SettingsClipboardSection> = {
  title: string;
  section: S;
  /** 复制时读取这一块的当前表单值 */
  readValue: () => unknown;
  /** 粘贴对话 / 生图 / 改图时，用来确认目标页已经有对应供应商 */
  readProviderConfigs: () => readonly ProviderCredential[];
  onPaste: (value: SettingsClipboardData[S]) => void;
};

/**
 * 对话设置某一块的复制 / 粘贴，放在分块标题右侧。
 *
 * 复制当前表单值为带分块标记的 JSON，便于贴到另一处对话设置。
 * 粘贴先校验再确认：校验不过就没有「覆盖」这回事。确认后由调用方整份替换这一块。
 */
export default function SettingsSectionClipboard<S extends SettingsClipboardSection>({
  title,
  section,
  readValue,
  readProviderConfigs,
  onPaste,
}: SettingsSectionClipboardProps<S>) {
  const { message } = App.useApp();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reading, setReading] = useState(false);
  /** 已校验通过、等待确认的粘贴内容；取消或关闭确认框时清空。 */
  const pendingRef = useRef<SettingsClipboardData[S] | null>(null);

  async function handleCopy() {
    const serialized = serializeSettingsSection(section, readValue());
    if (!serialized.ok) {
      message.warning(serialized.message);
      return;
    }
    try {
      await navigator.clipboard.writeText(serialized.text);
      message.success(section === 'providers' ? COPY_PROVIDERS_SUCCESS : copySuccess(title));
    } catch {
      message.error(COPY_FAILED);
    }
  }

  async function handlePasteClick() {
    setReading(true);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        message.warning(PASTE_EMPTY);
        return;
      }
      const configs = readProviderConfigs();
      const parsed = parseSettingsSectionPayload(
        text,
        section,
        Array.isArray(configs) ? configs : [],
      );
      if (!parsed.ok) {
        message.error(parsed.message);
        return;
      }
      pendingRef.current = parsed.value;
      setConfirmOpen(true);
    } catch {
      message.error(PASTE_FAILED);
    } finally {
      setReading(false);
    }
  }

  function closeConfirm() {
    pendingRef.current = null;
    setConfirmOpen(false);
  }

  function handleConfirm() {
    const next = pendingRef.current;
    closeConfirm();
    if (next == null) return;
    onPaste(next);
    message.success(pasteSuccess(title));
  }

  return (
    <div className={styles.header}>
      <Divider titlePlacement="start">{title}</Divider>
      <span className={styles.actions}>
        <Button type="link" size="small" htmlType="button" onClick={handleCopy}>
          {COPY_BUTTON}
        </Button>
        <Popconfirm
          open={confirmOpen}
          placement="bottomRight"
          title={pasteConfirmTitle(title)}
          description={
            section === 'providers'
              ? PASTE_PROVIDERS_CONFIRM_DESCRIPTION
              : pasteConfirmDescription(title)
          }
          okText={PASTE_CONFIRM_OK}
          cancelText={PASTE_CONFIRM_CANCEL}
          onConfirm={handleConfirm}
          // 只认关闭：打开一律由校验通过后自己置位，避免校验失败时确认框闪一下。
          onOpenChange={(next) => {
            if (!next) closeConfirm();
          }}
        >
          <Button
            type="link"
            size="small"
            htmlType="button"
            loading={reading}
            onClick={handlePasteClick}
          >
            {PASTE_BUTTON}
          </Button>
        </Popconfirm>
      </span>
    </div>
  );
}
