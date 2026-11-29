import { useRef, useState } from 'react';
import { App, Button, Input, Modal, Popconfirm } from 'antd';
import { VOICE_IN_USE_MESSAGE } from '@/app/api/voices/_shared/constants';
import type { SpeechProviderId, SpeechVoice } from '@/app/api/voices/_shared/types';
import {
  DELETE_CONFIRM,
  DELETE_LABEL,
  PREVIEW_LABEL,
  SELECT_LABEL,
  VOICE_EMPTY_LABEL,
  VOICE_MANAGE_TITLE,
} from './constants';
import styles from './VoiceManageModal.module.css';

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
  const { message } = App.useApp();
  const [draftNames, setDraftNames] = useState<Record<string, string>>({});
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const listed = voices.filter((voice) => voice.provider === provider && voice.modelId === modelId);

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
      title={VOICE_MANAGE_TITLE}
      open={open}
      width={560}
      destroyOnHidden
      footer={null}
      onCancel={onClose}
    >
      <div className={styles.list}>
        {listed.length === 0 ? <p className={styles.empty}>{VOICE_EMPTY_LABEL}</p> : null}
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
              {PREVIEW_LABEL}
            </Button>
            <Button type="link" onClick={() => onSelect(voice)}>
              {SELECT_LABEL}
            </Button>
            {voice.used ? (
              <Button type="link" danger onClick={() => message.error(VOICE_IN_USE_MESSAGE)}>
                {DELETE_LABEL}
              </Button>
            ) : (
              <Popconfirm
                title={DELETE_CONFIRM}
                okText={DELETE_LABEL}
                cancelText="取消"
                onConfirm={() => void onRemove(voice.id).catch(() => undefined)}
              >
                <Button type="link" danger>
                  {DELETE_LABEL}
                </Button>
              </Popconfirm>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}
