import { Button, Popconfirm, Typography, type TableColumnsType } from 'antd';
import type { SpeechVoice } from '@/app/api/voices/_shared/types';
import NameCell from './NameCell';
import styles from './columns.module.css';
import {
  ACTION_COLUMN_LABEL,
  CANCEL_LABEL,
  DELETE_CONFIRM,
  DELETE_LABEL,
  NAME_COLUMN_LABEL,
  PREVIEW_LABEL,
  SELECT_LABEL,
  WORKFLOW_COLUMN_LABEL,
  WORKFLOW_UNUSED_LABEL,
} from './constants';

type VoiceColumnActions = {
  editingId: string | null;
  onStartEdit: (voice: SpeechVoice) => void;
  onSave: (voice: SpeechVoice, name: string) => Promise<void>;
  onCancel: () => void;
  onPreview: (voice: SpeechVoice) => void;
  /** 正在等试听合成的音色。这一行的试听按钮转圈。 */
  previewingId: string | null;
  onSelect: (voice: SpeechVoice) => void;
  onRemove: (id: string) => void;
};

/** 音色管理表格：名称点击后直接编辑，工作流列只展示引用，操作列是试听、选用和删除。 */
export function createVoiceColumns(actions: VoiceColumnActions): TableColumnsType<SpeechVoice> {
  return [
    {
      title: NAME_COLUMN_LABEL,
      dataIndex: 'name',
      render: (_value, voice) => (
        <NameCell
          voice={voice}
          editing={actions.editingId === voice.id}
          onStartEdit={() => actions.onStartEdit(voice)}
          onSave={(name) => actions.onSave(voice, name)}
          onCancel={actions.onCancel}
        />
      ),
    },
    {
      title: WORKFLOW_COLUMN_LABEL,
      dataIndex: 'workflows',
      width: 220,
      ellipsis: true,
      render: (_value, voice) => {
        const text = voice.workflows.map((item) => item.name).join('、');
        if (!text) {
          return <Typography.Text type="secondary">{WORKFLOW_UNUSED_LABEL}</Typography.Text>;
        }
        return (
          <Typography.Text ellipsis={{ tooltip: text }} style={{ width: '100%' }}>
            {text}
          </Typography.Text>
        );
      },
    },
    {
      title: ACTION_COLUMN_LABEL,
      key: 'actions',
      width: 180,
      render: (_value, voice) => (
        <div className={styles.actions}>
          <Button
            type="link"
            size="small"
            htmlType="button"
            loading={actions.previewingId === voice.id}
            onClick={() => actions.onPreview(voice)}
          >
            {PREVIEW_LABEL}
          </Button>
          <Button
            type="link"
            size="small"
            htmlType="button"
            onClick={() => actions.onSelect(voice)}
          >
            {SELECT_LABEL}
          </Button>
          <Popconfirm
            title={DELETE_CONFIRM}
            okText={DELETE_LABEL}
            cancelText={CANCEL_LABEL}
            okButtonProps={{ danger: true }}
            onConfirm={() => actions.onRemove(voice.id)}
          >
            <Button type="link" size="small" htmlType="button" danger>
              {DELETE_LABEL}
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ];
}
