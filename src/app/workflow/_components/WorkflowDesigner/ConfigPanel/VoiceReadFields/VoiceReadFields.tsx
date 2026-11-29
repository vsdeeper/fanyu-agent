import { useEffect, useState } from 'react';
import { Button, Form, Input, InputNumber, Select } from 'antd';
import { SPEECH_MODELS } from '@/app/api/voices/_shared/constants';
import { SPEECH_PROVIDER_IDS, type SpeechVoice } from '@/app/api/voices/_shared/types';
import {
  EMPTY_SPEECH_TEXT_MESSAGE,
  EMPTY_VOICE_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import type { VoiceReadNodeData } from '@/app/api/workflow/_shared/types';
import { PROVIDER_LABELS } from '@/lib/model/constants';
import { useChatSettingsStore } from '@/stores/chat-settings';
import type { UpstreamOption } from '../../utils';
import PromptEditor from '../PromptEditor/PromptEditor';
import { useVoices } from './hooks/useVoices';
import { fromVoiceReadForm, toVoiceReadForm, type VoiceReadFormValues } from './utils';
import VoiceCloneModal from './VoiceCloneModal/VoiceCloneModal';
import styles from './VoiceReadFields.module.css';

type VoiceReadFieldsProps = {
  data: VoiceReadNodeData;
  upstream: UpstreamOption[];
  onChange: (data: VoiceReadNodeData) => void;
  /** 大于 0 时立刻标出运行前缺的字段。 */
  errorToken: number;
  /** 当前画布上已选中、可能还没保存的音色。 */
  draftVoiceIds: readonly string[];
};

/** 声音朗读：选供应商、音色和待合成文本。克隆从音色框后面打开。 */
export default function VoiceReadFields({
  data,
  upstream,
  onChange,
  errorToken,
  draftVoiceIds,
}: VoiceReadFieldsProps) {
  const [form] = Form.useForm<VoiceReadFormValues>();
  const [open, setOpen] = useState(false);
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const voices = useVoices({ providerConfigs, draftVoiceIds });

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (errorToken === 0) return;
    void form.validateFields().catch(() => undefined);
  }, [errorToken, form]);

  const models = SPEECH_MODELS[data.provider];
  const voiceOptions = voices.voices
    .filter((voice) => voice.provider === data.provider && voice.modelId === data.modelId)
    .map((voice) => ({ value: voice.voiceId, label: voice.name }));
  const knownVoice = voiceOptions.some((item) => item.value === data.voiceId);
  const selectOptions =
    data.voiceId && !knownVoice
      ? [{ value: data.voiceId, label: data.voiceId }, ...voiceOptions]
      : voiceOptions;

  const apply = (values: VoiceReadFormValues) => {
    onChange(fromVoiceReadForm(values, data));
  };

  const selectVoice = (voice: SpeechVoice) => {
    const next = fromVoiceReadForm(
      {
        ...toVoiceReadForm(data),
        voiceId: voice.voiceId,
        provider: voice.provider,
        modelId: voice.modelId,
      },
      { ...data, provider: voice.provider },
    );
    form.setFieldsValue(toVoiceReadForm(next));
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <Form
        form={form}
        layout="vertical"
        initialValues={toVoiceReadForm(data)}
        onValuesChange={(changed, values) => {
          if (changed.provider) {
            const modelId = SPEECH_MODELS[changed.provider][0]?.id ?? values.modelId;
            const nextValues = { ...values, provider: changed.provider, modelId, voiceId: '' };
            form.setFieldsValue({ modelId, voiceId: '' });
            onChange(fromVoiceReadForm(nextValues, data));
            return;
          }
          apply(values);
        }}
      >
        <Form.Item name="title" label="标题">
          <Input maxLength={40} />
        </Form.Item>
        <Form.Item name="provider" label="供应商">
          <Select
            options={SPEECH_PROVIDER_IDS.map((id) => ({ value: id, label: PROVIDER_LABELS[id] }))}
          />
        </Form.Item>
        <Form.Item name="modelId" label="模型">
          <Select
            disabled
            options={models.map((model) => ({ value: model.id, label: model.label }))}
          />
        </Form.Item>
        <div className={styles.voiceRow}>
          <Form.Item
            className={styles.grow}
            name="voiceId"
            label="音色"
            rules={[{ required: true, whitespace: true, message: EMPTY_VOICE_MESSAGE }]}
          >
            <Select
              options={selectOptions}
              placeholder="请选择音色"
              popupMatchSelectWidth={false}
            />
          </Form.Item>
          <Button className={styles.clone} onClick={() => setOpen(true)}>
            声音克隆
          </Button>
        </div>
        <Form.Item
          name="userPrompt"
          label="待合成文本"
          rules={[{ required: true, whitespace: true, message: EMPTY_SPEECH_TEXT_MESSAGE }]}
        >
          <PromptEditor options={upstream} insertVariable minRows={4} maxRows={10} />
        </Form.Item>
        <Form.Item name="rate" label="语速">
          <InputNumber min={0.5} max={2} step={0.1} />
        </Form.Item>
        <Form.Item name="volume" label="音量">
          <InputNumber min={0} max={100} step={1} precision={0} />
        </Form.Item>
      </Form>
      <VoiceCloneModal
        open={open}
        provider={data.provider}
        modelId={data.modelId}
        voices={voices.voices}
        onClose={() => setOpen(false)}
        onCreate={async (audio) => {
          await voices.create(data.provider, data.modelId, audio);
        }}
        onRename={async (id, name) => {
          await voices.rename(id, name);
        }}
        onRemove={(id) => voices.remove(id)}
        onPreview={async (voice) => {
          if (voice.previewUrl) return voice.previewUrl;
          const updated = await voices.preview(voice.id);
          return updated.previewUrl;
        }}
        onSelect={selectVoice}
      />
    </>
  );
}
