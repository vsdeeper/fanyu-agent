import { Button, Form, Input, Select } from 'antd';
import type { ConditionNodeData } from '@/app/api/workflow/_shared/types';
import type { UpstreamOption } from '../utils';
import { OPERATOR_OPTIONS } from './constants';
import FieldRefSelect from './FieldRefSelect';
import styles from './ConfigPanel.module.css';
import { fromConditionForm, newCaseId, toConditionForm, type ConditionFormValues } from './utils';

type ConditionFieldsProps = {
  data: ConditionNodeData;
  upstream: UpstreamOption[];
  onChange: (data: ConditionNodeData) => void;
};

/** 条件节点：每条分支对应画布右侧一个出线点，未命中时走「否则」。 */
export default function ConditionFields({ data, upstream, onChange }: ConditionFieldsProps) {
  const [form] = Form.useForm<ConditionFormValues>();

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toConditionForm(data)}
      onValuesChange={(_, values) => {
        const next = fromConditionForm(values, data);
        // 编号还没写进表单时先不回写，空编号会把这条分支的出线删掉。
        if (next.cases.some((item) => !item.id)) return;
        onChange(next);
      }}
    >
      <Form.Item name="title" label="标题">
        <Input maxLength={40} />
      </Form.Item>
      <Form.List name="cases">
        {(fields, { add, remove }) => (
          <>
            {fields.map(({ key, name, ...restField }, index) => (
              <div key={key}>
                <Form.Item {...restField} name={[name, 'id']} hidden>
                  <Input />
                </Form.Item>
                <Form.Item {...restField} name={[name, 'source']} label={`分支 ${index + 1}`}>
                  <FieldRefSelect options={upstream} />
                </Form.Item>
                <Form.Item noStyle shouldUpdate>
                  {() => {
                    const operator = form.getFieldValue(['cases', name, 'operator']) as
                      ConditionFormValues['cases'][number]['operator'] | undefined;
                    const needsValue = operator === 'eq' || operator === 'contains';
                    return (
                      <div className={styles.row}>
                        <Form.Item {...restField} name={[name, 'operator']} className={styles.grow}>
                          <Select options={OPERATOR_OPTIONS} />
                        </Form.Item>
                        <Form.Item
                          {...restField}
                          name={[name, 'value']}
                          hidden={!needsValue}
                          className={needsValue ? styles.grow : undefined}
                        >
                          <Input placeholder="比较值" />
                        </Form.Item>
                        <Button onClick={() => remove(name)}>删除</Button>
                      </div>
                    );
                  }}
                </Form.Item>
              </div>
            ))}
            <Button
              disabled={fields.length >= 12}
              onClick={() =>
                add({
                  id: newCaseId(),
                  source: { sourceNodeId: '', sourceField: '' },
                  operator: 'eq',
                  value: '',
                })
              }
            >
              添加分支
            </Button>
          </>
        )}
      </Form.List>
      <p className={styles.empty}>未命中任何分支时走「否则」。</p>
    </Form>
  );
}
