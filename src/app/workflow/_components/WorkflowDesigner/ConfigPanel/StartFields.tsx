import { Button, Form, Input, Switch } from 'antd';
import { VARIABLE_NAME_PATTERN } from '@/app/api/workflow/_shared/constants';
import type { StartNodeData } from '@/app/api/workflow/_shared/types';
import styles from './ConfigPanel.module.css';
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
      <Form.List name="variables">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }, index) => (
              <div key={key} className={styles.row}>
                <Form.Item
                  {...restField}
                  className={styles.grow}
                  name={[name, 'name']}
                  label={index === 0 ? '变量名' : undefined}
                  normalize={(value: string) => value.trim()}
                  rules={[{ pattern: VARIABLE_NAME_PATTERN, message: '字母或下划线开头' }]}
                >
                  <Input maxLength={32} />
                </Form.Item>
                <Form.Item
                  {...restField}
                  name={[name, 'required']}
                  label={index === 0 ? '必填' : undefined}
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
                <Form.Item label={index === 0 ? ' ' : undefined}>
                  <Button disabled={fields.length <= 1} onClick={() => remove(name)}>
                    删除
                  </Button>
                </Form.Item>
              </div>
            ))}
            <Button
              disabled={fields.length >= 20}
              onClick={() => add({ name: `field${fields.length + 1}`, required: false })}
            >
              添加变量
            </Button>
          </>
        )}
      </Form.List>
    </Form>
  );
}
