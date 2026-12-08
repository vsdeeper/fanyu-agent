import { useEffect, useState } from 'react';
import { Form, Input, Select } from 'antd';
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
import ReadSettings from './ReadSettings/ReadSettings';
import styles from './VoiceReadFields.module.css';
import { fromVoiceReadForm, toVoiceReadForm, type VoiceReadFormValues } from './utils';
import VoiceCloneModal from './VoiceCloneModal/VoiceCloneModal';
import VoiceManageModal from './VoiceManageModal/VoiceManageModal';
import VoiceSelect from './VoiceSelect/VoiceSelect';

type VoiceReadFieldsProps = {
  data: VoiceReadNodeData;
  upstream: UpstreamOption[];
  onChange: (data: VoiceReadNodeData) => void;
  /** 大于 0 时立刻标出运行前缺的字段。 */
  errorToken: number;
  /** 当前画布上已选中、可能还没保存的音色。 */
  draftVoiceIds: readonly string[];
  /** 当前正在编辑的工作流。 */
  workflowId: string;
  /** 工作流保存成功后递增，用来重算音色被哪些工作流引用。 */
  voiceUsageRevision: number;
  /**
   * 插入变量时展开成正文。key 是 `节点id.字段`。
   * 来自运行区已填输入和已完成节点产出。
   */
  variableTexts?: Record<string, string>;
};

/** 声音朗读：选供应商、音色和朗读文字。克隆和管理都在音色框后面。 */
export default function VoiceReadFields({
  data,
  upstream,
  onChange,
  errorToken,
  draftVoiceIds,
  workflowId,
  voiceUsageRevision,
  variableTexts,
}: VoiceReadFieldsProps) {
  const [form] = Form.useForm<VoiceReadFormValues>();
  const [cloneOpen, setCloneOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);
  const voices = useVoices({
    providerConfigs,
    draftVoiceIds,
    workflowId,
    usageRevision: voiceUsageRevision,
  });

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (errorToken === 0) return;
    void form.validateFields().catch(() => undefined);
  }, [errorToken, form]);

  // 打开管理弹窗时按当前草稿重拉。保存前后草稿 id 一样时，列表里的使用中会停在旧结果。
  useEffect(() => {
    if (!manageOpen) return;
    void voices.reload();
  }, [manageOpen, voices.reload]);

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

  const applyVoice = (voice: SpeechVoice) => {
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
        <Form.Item
          name="voiceId"
          label="音色"
          rules={[{ required: true, whitespace: true, message: EMPTY_VOICE_MESSAGE }]}
        >
          <VoiceSelect
            options={selectOptions}
            onClone={() => setCloneOpen(true)}
            onManage={() => setManageOpen(true)}
          />
        </Form.Item>
        <Form.Item
          className={styles.promptItem}
          name="userPrompt"
          label={
            <span className={styles.promptLabel}>
              朗读文字
              <ReadSettings
                value={toVoiceReadForm(data)}
                voiceId={
                  voices.voices.find(
                    (voice) =>
                      voice.provider === data.provider &&
                      voice.modelId === data.modelId &&
                      voice.voiceId === data.voiceId,
                  )?.id ?? null
                }
                providerConfigs={providerConfigs}
                onChange={(settings) => {
                  onChange(fromVoiceReadForm({ ...toVoiceReadForm(data), ...settings }, data));
                }}
              />
            </span>
          }
          rules={[{ required: true, whitespace: true, message: EMPTY_SPEECH_TEXT_MESSAGE }]}
        >
          <PromptEditor
            options={upstream}
            insertVariable
            speechMarkup
            variableTexts={variableTexts}
            rows={4}
          />
        </Form.Item>
      </Form>
      <VoiceCloneModal
        open={cloneOpen}
        onClose={() => setCloneOpen(false)}
        onCreate={async (audio) => {
          const created = await voices.create(data.provider, data.modelId, audio);
          applyVoice(created);
          return created;
        }}
      />
      <VoiceManageModal
        open={manageOpen}
        provider={data.provider}
        modelId={data.modelId}
        voices={voices.voices}
        onClose={() => setManageOpen(false)}
        onRename={async (id, name) => {
          await voices.rename(id, name);
        }}
        onRemove={(id) => voices.remove(id)}
        onPreview={async (voice) => {
          if (voice.previewUrl) return voice.previewUrl;
          const updated = await voices.preview(voice.id);
          return updated.previewUrl;
        }}
        onSelect={(voice) => {
          applyVoice(voice);
          setManageOpen(false);
        }}
      />
    </>
  );
}
