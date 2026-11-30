import { Popconfirm, Space, Spin, Typography, type TableColumnsType } from 'antd';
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
  /** 正在等试听音频的音色。这一行的试听换成转圈。 */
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
      width: 144,
      render: (_value, voice) => (
        <Space size="middle">
          {actions.previewingId === voice.id ? (
            <span className={styles.previewing} role="status" aria-label={PREVIEW_LABEL}>
              <Spin size="small" />
            </span>
          ) : (
            <Typography.Link onClick={() => actions.onPreview(voice)}>
              {PREVIEW_LABEL}
            </Typography.Link>
          )}
          <Typography.Link onClick={() => actions.onSelect(voice)}>{SELECT_LABEL}</Typography.Link>
          <Popconfirm
            title={DELETE_CONFIRM}
            okText={DELETE_LABEL}
            cancelText={CANCEL_LABEL}
            okButtonProps={{ danger: true }}
            onConfirm={() => actions.onRemove(voice.id)}
          >
            <Typography.Link type="danger">{DELETE_LABEL}</Typography.Link>
          </Popconfirm>
        </Space>
      ),
    },
  ];
}
