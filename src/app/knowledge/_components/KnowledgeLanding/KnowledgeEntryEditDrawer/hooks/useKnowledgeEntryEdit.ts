import { useState } from 'react';
import { App } from 'antd';
import { apiPatch } from '@/lib/client/api-client';
import { buildKnowledgeEntryUrl } from '@/app/api/knowledge/_shared/url';
import type { KnowledgeEntry } from '@/app/api/knowledge/_shared/types';
import { useKnowledgeEntryDetail } from '../../hooks/useKnowledgeEntryDetail';
import { DISCARD_TITLE } from '../constants';
import type { KnowledgeEntryEditValues } from '../types';
import { diffEntryPatch } from '../utils';

type Options = {
  entryId: string | null;
  /** 保存成功后通知列表和查看抽屉刷新 */
  onSaved: () => void;
  onClose: () => void;
};

/**
 * 编辑抽屉的数据与动作：按 id 读取全文；保存只提交有变化的字段，成功后关闭；
 * 有未保存改动时，关闭前先确认。失败提示由 api-client 弹出。
 */
export function useKnowledgeEntryEdit({ entryId, onSaved, onClose }: Options) {
  const { message, modal } = App.useApp();
  const { entry, loading, replace } = useKnowledgeEntryDetail(entryId);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [syncedId, setSyncedId] = useState(entryId);
  if (syncedId !== entryId) {
    setSyncedId(entryId);
    setDirty(false);
  }

  const handleValuesChange = (_: unknown, values: KnowledgeEntryEditValues) => {
    if (entry) setDirty(Object.keys(diffEntryPatch(entry, values)).length > 0);
  };

  const finish = async (values: KnowledgeEntryEditValues) => {
    if (!entryId || !entry) return;
    const patch = diffEntryPatch(entry, values);
    if (!Object.keys(patch).length) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      replace(await apiPatch<KnowledgeEntry>(buildKnowledgeEntryUrl(entryId), patch));
      setDirty(false);
      message.success('已保存');
      onSaved();
      onClose();
    } catch {
      // 失败提示已由 api-client 弹出，保持打开以便重试
    } finally {
      setSaving(false);
    }
  };

  /** 取消、右上角关闭、遮罩、Esc：有改动先确认 */
  const close = () => {
    if (!dirty) {
      onClose();
      return;
    }
    modal.confirm({
      title: DISCARD_TITLE,
      okText: '放弃',
      cancelText: '继续编辑',
      okButtonProps: { danger: true },
      onOk: onClose,
    });
  };

  return { entry, loading, saving, handleValuesChange, finish, close };
}
