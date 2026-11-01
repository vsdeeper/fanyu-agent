import { Form, Input } from 'antd';
import { findEndOutputNameIssue } from '@/app/api/workflow/_shared/output-name';
import type { EndNodeData } from '@/app/api/workflow/_shared/types';
import type { UpstreamOption } from '../utils';
import EndOutputList from './EndOutputList/EndOutputList';
import { OUTPUTS_FORM_LABEL } from './EndOutputList/constants';
import { fromEndForm, toEndForm, type EndFormValues } from './utils';

type EndFieldsProps = {
  data: EndNodeData;
  upstream: UpstreamOption[];
  onChange: (data: EndNodeData) => void;
};

/** 结束节点：选出运行结果里要展示的上游字段。 */
export default function EndFields({ data, upstream, onChange }: EndFieldsProps) {
  const [form] = Form.useForm<EndFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toEndForm(data)}
      onValuesChange={(_, values) => onChange(fromEndForm(values, data))}
    >
      <Form.Item name="title" label="标题">
        <Input maxLength={40} />
      </Form.Item>
      <Form.Item
        name="outputs"
        label={OUTPUTS_FORM_LABEL}
        rules={[
          {
            validator: (_, value: EndFormValues['outputs'] | undefined) => {
              const issue = findEndOutputNameIssue(value ?? []);
              return issue ? Promise.reject(new Error(issue)) : Promise.resolve();
            },
          },
        ]}
      >
        <EndOutputList upstream={upstream} />
      </Form.Item>
    </Form>
  );
}
