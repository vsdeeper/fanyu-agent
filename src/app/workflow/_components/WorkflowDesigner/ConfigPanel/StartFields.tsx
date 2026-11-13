import { Form, Input } from 'antd';
import type { StartNodeData } from '@/app/api/workflow/_shared/types';
import StartVariableList from './StartVariableList/StartVariableList';
import { VARIABLES_FORM_LABEL } from './StartVariableList/constants';
import { findStartVariableKeyIssue, findStartVariableNameIssue } from './StartVariableList/utils';
import { fromStartForm, toStartForm, type StartFormValues } from './utils';

type StartFieldsProps = {
  data: StartNodeData;
  onChange: (data: StartNodeData) => void;
};

/** 开始节点：声明运行前要填写的文本变量。 */
export default function StartFields({ data, onChange }: StartFieldsProps) {
  const [form] = Form.useForm<StartFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toStartForm(data)}
      onValuesChange={(_, values) => onChange(fromStartForm(values, data))}
    >
      <Form.Item name="title" label="标题">
        <Input maxLength={40} />
      </Form.Item>
      <Form.Item
        name="variables"
        label={VARIABLES_FORM_LABEL}
        rules={[
          {
            validator: (_, value: StartFormValues['variables'] | undefined) => {
              const keyIssue = findStartVariableKeyIssue(value);
              if (keyIssue) return Promise.reject(new Error(keyIssue));
              const nameIssue = findStartVariableNameIssue(value);
              return nameIssue ? Promise.reject(new Error(nameIssue)) : Promise.resolve();
            },
          },
        ]}
      >
        <StartVariableList />
      </Form.Item>
    </Form>
  );
}
