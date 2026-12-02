import { useEffect, useState } from 'react';
import { Empty, Modal, Table } from 'antd';
import type { SpeechProviderId, SpeechVoice } from '@/app/api/voices/_shared/types';
import { createVoiceColumns } from './columns';
import { VOICE_EMPTY_LABEL, VOICE_MANAGE_TITLE } from './constants';
import { nameCellRowClass } from './NameCell';
import {
  beginVoicePreview,
  cancelVoicePreview,
  finishVoicePreview,
  isVoicePreviewCurrent,
  playVoicePreview,
} from './utils';

type VoiceManageModalProps = {
  open: boolean;
  provider: SpeechProviderId;
  modelId: string;
  voices: SpeechVoice[];
  onClose: () => void;
  onRename: (id: string, name: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onPreview: (voice: SpeechVoice) => Promise<string | null>;
  onSelect: (voice: SpeechVoice) => void;
};

/** 维护当前模型下的音色：改名、试听、选用和删除。 */
export default function VoiceManageModal({
  open,
  provider,
  modelId,
  voices,
  onClose,
  onRename,
  onRemove,
  onPreview,
  onSelect,
}: VoiceManageModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    setEditingId(null);
    if (!open) setPreviewingId(null);
  }

  useEffect(() => {
    if (open) return;
    cancelVoicePreview();
  }, [open]);

  const listed = voices.filter((voice) => voice.provider === provider && voice.modelId === modelId);

  /** 进入名称单元格的编辑。已经在编辑的同一格不再重开。 */
  const startEdit = (voice: SpeechVoice) => {
    setEditingId((current) => (current === voice.id ? current : voice.id));
  };

  /** 提交当前单元格的名称。失败时拒绝，单元格留在编辑态。 */
  const saveEdit = async (voice: SpeechVoice, name: string) => {
    await onRename(voice.id, name);
    setEditingId(null);
  };

  /** 等试听接口返回前按钮转圈。同一行重复点忽略，换一行则取消上一行。 */
  const preview = (voice: SpeechVoice) => {
    const serial = beginVoicePreview(voice.id);
    if (serial == null) return;
    if (!voice.previewUrl) setPreviewingId(voice.id);
    void playVoicePreview(voice, onPreview, () => isVoicePreviewCurrent(serial)).finally(() => {
      if (!finishVoicePreview(serial)) return;
      setPreviewingId(null);
    });
  };

  const columns = createVoiceColumns({
    editingId,
    previewingId,
    onStartEdit: startEdit,
    onSave: saveEdit,
    onCancel: () => setEditingId(null),
    onPreview: preview,
    onSelect,
    onRemove: (id) => void onRemove(id).catch(() => undefined),
  });

  return (
    <Modal
      title={VOICE_MANAGE_TITLE}
      open={open}
      width={720}
      destroyOnHidden
      footer={null}
      onCancel={onClose}
    >
      <Table
        rowKey="id"
        size="middle"
        tableLayout="fixed"
        rowClassName={nameCellRowClass}
        pagination={false}
        columns={columns}
        dataSource={listed}
        locale={{
          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={VOICE_EMPTY_LABEL} />,
        }}
      />
    </Modal>
  );
}
