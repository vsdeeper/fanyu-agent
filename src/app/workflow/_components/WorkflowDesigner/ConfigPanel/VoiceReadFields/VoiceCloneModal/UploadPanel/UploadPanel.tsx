import { useRef, useState } from 'react';
import { UploadOutlined } from '@ant-design/icons';
import { App } from 'antd';
import { SAMPLE_TYPE_MESSAGE, SAMPLE_UNREADABLE_MESSAGE } from '@/app/api/voices/_shared/constants';
import { fileToWav } from '../../sample';
import { UPLOAD_ACTION_LABEL, UPLOAD_SIZE_HINT } from './constants';
import styles from './UploadPanel.module.css';

type UploadPanelProps = {
  onSample: (blob: Blob | null) => void;
  busy?: boolean;
};

/** 上传页：点按或拖入 WAV、MP3、M4A，转成复刻用的样本。 */
export default function UploadPanel({ onSample, busy = false }: UploadPanelProps) {
  const { message } = App.useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const upload = async (file: File) => {
    try {
      onSample(await fileToWav(file));
    } catch (err) {
      message.error(err instanceof Error ? err.message : SAMPLE_UNREADABLE_MESSAGE);
      onSample(null);
    }
  };

  return (
    <div
      className={dragOver ? styles.dropActive : styles.drop}
      role="button"
      tabIndex={busy ? -1 : 0}
      aria-disabled={busy}
      onClick={() => {
        if (!busy) fileRef.current?.click();
      }}
      onKeyDown={(event) => {
        if (busy) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          fileRef.current?.click();
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!busy) setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
        setDragOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragOver(false);
        if (busy) return;
        const file = event.dataTransfer.files[0];
        if (file) void upload(file);
      }}
    >
      <span className={styles.icon}>
        <UploadOutlined />
      </span>
      <div className={styles.title}>{UPLOAD_ACTION_LABEL}</div>
      <div className={styles.size}>{UPLOAD_SIZE_HINT}</div>
      <p className={styles.type}>{SAMPLE_TYPE_MESSAGE}</p>
      <input
        ref={fileRef}
        className={styles.file}
        type="file"
        accept=".wav,.mp3,.m4a,audio/wav,audio/mpeg,audio/mp4"
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
