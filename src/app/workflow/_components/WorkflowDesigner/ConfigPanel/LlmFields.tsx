import { useEffect } from 'react';
import { Form, Input, Select, Switch } from 'antd';
import { PROVIDER_LABELS } from '@/lib/model/constants';
import { filterProvidersByCapability } from '@/lib/model/settings';
import {
  EMPTY_MODEL_MESSAGE,
  EMPTY_USER_PROMPT_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import { SYSTEM_PROMPT_PRESETS } from '@/app/api/workflow/_shared/prompt-presets';
import type { LlmNodeData } from '@/app/api/workflow/_shared/types';
import { useChatSettingsStore } from '@/stores/chat-settings';
import type { UpstreamOption } from '../utils';
import {
  USE_LOCATION_HINT,
  USE_LOCATION_LABEL,
  WEB_SEARCH_LABEL,
  WORD_COUNT_HINT,
  WORD_COUNT_LABEL,
} from './constants';
import PromptEditor from './PromptEditor/PromptEditor';
import { fromLlmForm, toLlmForm, type LlmFormValues } from './utils';

type LlmFieldsProps = {
  data: LlmNodeData;
  upstream: UpstreamOption[];
  onChange: (data: LlmNodeData) => void;
  /** 大于 0 时立刻标出运行前缺的字段。保存不触发。 */
  errorToken: number;
};

/** 大模型节点：供应商和模型写在节点上，密钥用右下角全局配置。 */
export default function LlmFields({ data, upstream, onChange, errorToken }: LlmFieldsProps) {
  const [form] = Form.useForm<LlmFormValues>();
  const providerConfigs = useChatSettingsStore((state) => state.providerConfigs);
  const hydrate = useChatSettingsStore((state) => state.hydrate);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (errorToken === 0) return;
    void form.validateFields().catch(() => undefined);
  }, [errorToken, form]);

  const options = filterProvidersByCapability(providerConfigs, 'chat').map((item) => ({
    value: item.provider,
    label: PROVIDER_LABELS[item.provider],
  }));
  const known = options.some((item) => item.value === data.provider);
  const selectOptions = known
    ? options
    : [{ value: data.provider, label: PROVIDER_LABELS[data.provider] }, ...options];

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toLlmForm(data)}
      onValuesChange={(_, values) => onChange(fromLlmForm(values, data))}
    >
      <Form.Item name="title" label="标题">
        <Input maxLength={40} />
      </Form.Item>
      <Form.Item name="provider" label="供应商">
        <Select options={selectOptions} />
      </Form.Item>
      <Form.Item
        name="modelId"
        label="模型"
        rules={[{ required: true, whitespace: true, message: EMPTY_MODEL_MESSAGE }]}
      >
        <Input placeholder="例如 deepseek-v4-flash" maxLength={200} />
      </Form.Item>
      <Form.Item
        layout="horizontal"
        colon={false}
        labelAlign="left"
        name="useLocation"
        label={USE_LOCATION_LABEL}
        tooltip={USE_LOCATION_HINT}
        valuePropName="checked"
        labelCol={{ flex: 'auto' }}
        wrapperCol={{ flex: 'none' }}
      >
        <Switch />
      </Form.Item>
      <Form.Item
        layout="horizontal"
        colon={false}
        labelAlign="left"
        name="webSearch"
        label={WEB_SEARCH_LABEL}
        valuePropName="checked"
        labelCol={{ flex: 'auto' }}
        wrapperCol={{ flex: 'none' }}
      >
        <Switch />
      </Form.Item>
      <Form.Item
        layout="horizontal"
        colon={false}
        labelAlign="left"
        name="wordCount"
        label={WORD_COUNT_LABEL}
        tooltip={WORD_COUNT_HINT}
        valuePropName="checked"
        labelCol={{ flex: 'auto' }}
        wrapperCol={{ flex: 'none' }}
      >
        <Switch />
      </Form.Item>
      <Form.Item name="systemPrompt" label="系统提示词">
        <PromptEditor
          options={upstream}
          presets={SYSTEM_PROMPT_PRESETS}
          insertVariable={false}
          minRows={3}
          maxRows={8}
        />
      </Form.Item>
      <Form.Item
        name="userPrompt"
        label="用户提示词"
        rules={[{ required: true, whitespace: true, message: EMPTY_USER_PROMPT_MESSAGE }]}
      >
        <PromptEditor options={upstream} minRows={4} maxRows={10} />
      </Form.Item>
    </Form>
  );
}
