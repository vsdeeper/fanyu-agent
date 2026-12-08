import { useState } from 'react';
import { AudioOutlined, ReadOutlined, SyncOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { CLONE_SCRIPTS } from '@/app/api/voices/_shared/constants';
import {
  NEXT_SCRIPT_LABEL,
  RERECORD_HINT,
  RERECORD_LABEL,
  SCRIPT_CARD_TITLE,
  START_RECORD_HINT,
  START_RECORD_LABEL,
  STOP_RECORD_HINT,
  STOP_RECORD_LABEL,
} from './constants';
import { useMicrophoneLabel } from './hooks/useMicrophoneLabel';
import { useSampleRecorder } from './hooks/useSampleRecorder';
import styles from './RecordPanel.module.css';

type RecordPanelProps = {
  sampleUrl: string | null;
  onSample: (blob: Blob | null) => void;
  busy?: boolean;
};

/** 录制页：展示当前麦克风和示范文案，用圆形按钮开始、停止或重录。 */
export default function RecordPanel({ sampleUrl, onSample, busy = false }: RecordPanelProps) {
  const [scriptIndex, setScriptIndex] = useState(0);
  const [labelVersion, setLabelVersion] = useState(0);
  const microphoneLabel = useMicrophoneLabel(labelVersion);
  const { recording, startRecording, stopRecording } = useSampleRecorder(onSample);
  const script = CLONE_SCRIPTS[scriptIndex] ?? CLONE_SCRIPTS[0];
  let actionLabel = START_RECORD_LABEL;
  let actionHint = START_RECORD_HINT;
  if (recording) {
    actionLabel = STOP_RECORD_LABEL;
    actionHint = STOP_RECORD_HINT;
  } else if (sampleUrl) {
    actionLabel = RERECORD_LABEL;
    actionHint = RERECORD_HINT;
  }

  return (
    <div className={styles.panel}>
      <div className={styles.device}>
        <AudioOutlined />
        <span>{microphoneLabel}</span>
      </div>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.cardTitle}>
            <ReadOutlined />
            {SCRIPT_CARD_TITLE}
          </span>
          <Button
            className={styles.nextScript}
            type="link"
            icon={<SyncOutlined />}
            disabled={busy || recording}
            onClick={() => setScriptIndex((index) => (index + 1) % CLONE_SCRIPTS.length)}
          >
            {NEXT_SCRIPT_LABEL}
          </Button>
        </div>
        <p className={styles.script}>{script}</p>
      </section>
      <section className={styles.recordCard}>
        <button
          type="button"
          className={recording ? styles.recordButtonActive : styles.recordButton}
          disabled={busy}
          aria-label={actionLabel}
          onClick={() => {
            if (recording) {
              stopRecording();
              return;
            }
            void startRecording().then(() => setLabelVersion((version) => version + 1));
          }}
        >
          <AudioOutlined />
        </button>
        <div className={styles.recordTitle}>{actionLabel}</div>
        <div className={styles.recordHint}>{actionHint}</div>
      </section>
    </div>
  );
}
