import { Form, Input, Segmented } from 'antd';
import type { ConfirmMode, ConfirmNodeData } from '@/app/api/workflow/_shared/types';
import { CONFIRM_MODE_HINT } from './constants';

type ConfirmFormValues = {
  title: string;
  mode: ConfirmMode;
};

type ConfirmFieldsProps = {
  data: ConfirmNodeData;
  onChange: (data: ConfirmNodeData) => void;
};

/** 确认节点：标题，以及是点选一项还是确认整段正文。 */
export default function ConfirmFields({ data, onChange }: ConfirmFieldsProps) {
  const [form] = Form.useForm<ConfirmFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={{ title: data.title, mode: data.mode }}
      onValuesChange={(_, values) =>
        onChange({
          kind: 'confirm',
          title: values.title ?? data.title,
          mode: values.mode ?? data.mode,
        })
      }
    >
      <Form.Item name="title" label="标题">
        <Input maxLength={40} />
      </Form.Item>
      <Form.Item name="mode" label="确认方式" tooltip={CONFIRM_MODE_HINT}>
        <Segmented
          block
          options={[
            { label: '选择', value: 'choice' },
            { label: '全文', value: 'text' },
          ]}
        />
      </Form.Item>
    </Form>
  );
}
