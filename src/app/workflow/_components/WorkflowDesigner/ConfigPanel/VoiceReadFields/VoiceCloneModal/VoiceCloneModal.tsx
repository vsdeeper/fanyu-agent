import { useEffect, useRef, useState } from 'react';
import { AudioOutlined, UploadOutlined } from '@ant-design/icons';
import { App, Button, Modal } from 'antd';
import { CLONE_HINT, SAMPLE_REQUIRED_MESSAGE } from '@/app/api/voices/_shared/constants';
import type { SpeechVoice } from '@/app/api/voices/_shared/types';
import { wavBlobToDataUri } from '../sample';
import { CONFIRM_LABEL, RECORD_TAB_LABEL, UPLOAD_TAB_LABEL } from './constants';
import RecordPanel from './RecordPanel/RecordPanel';
import UploadPanel from './UploadPanel/UploadPanel';
import styles from './VoiceCloneModal.module.css';

type VoiceCloneTab = 'record' | 'upload';

type VoiceCloneModalProps = {
  open: boolean;
  onClose: () => void;
  /** 复刻成功后返回新音色，由调用方写回节点。 */
  onCreate: (audio: string) => Promise<SpeechVoice>;
};

/** 录制或上传一段声音并复刻。已有音色的改名、试听和删除不在这里。 */
export default function VoiceCloneModal({ open, onClose, onCreate }: VoiceCloneModalProps) {
  const { message } = App.useApp();
  const [tab, setTab] = useState<VoiceCloneTab>('record');
  const [sample, setSample] = useState<Blob | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const sampleUrlRef = useRef<string | null>(null);

  const replaceSample = (blob: Blob | null) => {
    if (sampleUrlRef.current) URL.revokeObjectURL(sampleUrlRef.current);
    const url = blob ? URL.createObjectURL(blob) : null;
    sampleUrlRef.current = url;
    setSample(blob);
    setSampleUrl(url);
  };

  useEffect(() => {
    return () => {
      if (sampleUrlRef.current) URL.revokeObjectURL(sampleUrlRef.current);
    };
  }, []);

  const close = () => {
    if (creating) return;
    replaceSample(null);
    setTab('record');
    onClose();
  };

  const create = async () => {
    if (!sample) {
      message.error(SAMPLE_REQUIRED_MESSAGE);
      return;
    }
    setCreating(true);
    try {
      await onCreate(await wavBlobToDataUri(sample));
      replaceSample(null);
      setTab('record');
      onClose();
    } catch {
      // 请求层已经提示
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      classNames={{ header: styles.header, title: styles.title, body: styles.body }}
      title={
        <div className={styles.tabs}>
          <button
            type="button"
            className={tab === 'record' ? styles.tabActive : styles.tab}
            onClick={() => setTab('record')}
          >
            <AudioOutlined />
            {RECORD_TAB_LABEL}
          </button>
          <button
            type="button"
            className={tab === 'upload' ? styles.tabActive : styles.tab}
            onClick={() => setTab('upload')}
          >
            <UploadOutlined />
            {UPLOAD_TAB_LABEL}
          </button>
        </div>
      }
      open={open}
      width={640}
      destroyOnHidden
      closable={!creating}
      mask={{ closable: !creating }}
      keyboard={!creating}
      onCancel={close}
      footer={
        <Button type="primary" loading={creating} onClick={() => void create()}>
          {CONFIRM_LABEL}
        </Button>
      }
    >
      {tab === 'record' ? (
        <RecordPanel sampleUrl={sampleUrl} onSample={replaceSample} busy={creating} />
      ) : (
        <UploadPanel onSample={replaceSample} busy={creating} />
      )}
      {sampleUrl ? <audio className={styles.audio} controls src={sampleUrl} /> : null}
      <p className={styles.hint}>{CLONE_HINT}</p>
    </Modal>
  );
}
