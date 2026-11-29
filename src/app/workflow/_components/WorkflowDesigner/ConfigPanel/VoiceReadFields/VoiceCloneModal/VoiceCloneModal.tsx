import { useEffect, useRef, useState } from 'react';
import { App, Button, Input, Modal, Popconfirm } from 'antd';
import { CLONE_HINT, CLONE_SCRIPT, VOICE_IN_USE_MESSAGE } from '@/app/api/voices/_shared/constants';
import type { SpeechProviderId, SpeechVoice } from '@/app/api/voices/_shared/types';
import { wavBlobToDataUri } from '../sample';
import SampleCapture from './SampleCapture/SampleCapture';
import styles from './VoiceCloneModal.module.css';

type VoiceCloneModalProps = {
  open: boolean;
  provider: SpeechProviderId;
  modelId: string;
  voices: SpeechVoice[];
  onClose: () => void;
  onCreate: (audio: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onPreview: (voice: SpeechVoice) => Promise<string | null>;
  onSelect: (voice: SpeechVoice) => void;
};

/** 全局音色库。复刻、试听、选择、改名和删除都在这里，不写进工作流图。 */
export default function VoiceCloneModal({
  open,
  provider,
  modelId,
  voices,
  onClose,
  onCreate,
  onRename,
  onRemove,
  onPreview,
  onSelect,
}: VoiceCloneModalProps) {
  const { message } = App.useApp();
  const [sample, setSample] = useState<Blob | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const previewAudio = useRef<HTMLAudioElement | null>(null);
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
    replaceSample(null);
    onClose();
  };

  const listed = voices.filter((voice) => voice.provider === provider && voice.modelId === modelId);

  const create = async () => {
    if (!sample) {
      message.error('请先录音或上传音频');
      return;
    }
    setCreating(true);
    try {
      await onCreate(await wavBlobToDataUri(sample));
      replaceSample(null);
    } catch {
      // 请求层已经提示
    } finally {
      setCreating(false);
    }
  };

  const listen = async (voice: SpeechVoice) => {
    try {
      const url = voice.previewUrl ?? (await onPreview(voice));
      const audio = previewAudio.current ?? new Audio();
      previewAudio.current = audio;
      if (!url) return;
      audio.src = url;
      await audio.play();
    } catch {
      // 请求层已经提示；播放被浏览器拦住时不再另报
    }
  };

  return (
    <Modal
      title="声音克隆"
      open={open}
      width={560}
      destroyOnHidden
      onCancel={close}
      footer={
        <Button onClick={close} disabled={creating}>
          关闭
        </Button>
      }
    >
      <p className={styles.script}>{CLONE_SCRIPT}</p>
      <SampleCapture sampleUrl={sampleUrl} onSample={replaceSample} busy={creating} />
      <Button type="primary" onClick={() => void create()} loading={creating} disabled={!sample}>
        开始复刻
      </Button>
      <p className={styles.hint}>{CLONE_HINT}</p>
      <div className={styles.list}>
        {listed.length === 0 ? <p className={styles.empty}>还没有音色</p> : null}
        {listed.map((voice) => (
          <div key={voice.id} className={styles.row}>
            <div
              className={voice.used ? styles.lockedName : styles.name}
              onClick={() => {
                if (voice.used) message.error(VOICE_IN_USE_MESSAGE);
              }}
            >
              <Input
                value={draftNames[voice.id] ?? voice.name}
                maxLength={40}
                disabled={voice.used}
                onChange={(event) =>
                  setDraftNames((current) => ({ ...current, [voice.id]: event.target.value }))
                }
                onBlur={() => {
                  const next = (draftNames[voice.id] ?? voice.name).trim();
                  const clearDraft = () =>
                    setDraftNames((current) => {
                      const copy = { ...current };
                      delete copy[voice.id];
                      return copy;
                    });
                  if (!next || next === voice.name) {
                    clearDraft();
                    return;
                  }
                  void onRename(voice.id, next).then(clearDraft).catch(clearDraft);
                }}
              />
            </div>
            <Button type="link" onClick={() => void listen(voice)}>
              试听
            </Button>
            <Button type="link" onClick={() => onSelect(voice)}>
              选择
            </Button>
            {voice.used ? (
              <Button type="link" danger onClick={() => message.error(VOICE_IN_USE_MESSAGE)}>
                删除
              </Button>
            ) : (
              <Popconfirm
                title="删除这个音色？"
                okText="删除"
                cancelText="取消"
                onConfirm={() => void onRemove(voice.id).catch(() => undefined)}
              >
                <Button type="link" danger>
                  删除
                </Button>
              </Popconfirm>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}
