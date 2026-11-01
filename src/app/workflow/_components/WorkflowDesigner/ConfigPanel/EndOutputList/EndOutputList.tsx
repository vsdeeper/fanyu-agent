import { DeleteOutlined } from '@ant-design/icons';
import { Button, Card, Input, Popconfirm } from 'antd';
import type { UpstreamOption } from '../../utils';
import FieldRefSelect from '../FieldRefSelect';
import type { EndFormOutput } from '../utils';
import {
  ADD_OUTPUT_LABEL,
  DELETE_OUTPUT_CONFIRM,
  DELETE_OUTPUT_LABEL,
  END_OUTPUT_MAX,
  OUTPUT_GROUP_TITLE,
  OUTPUT_NAME_LABEL,
  OUTPUT_SOURCE_LABEL,
} from './constants';
import styles from './EndOutputList.module.css';
import { nextOutputName, replaceEndOutput } from './utils';

type EndOutputListProps = {
  id?: string;
  value?: EndFormOutput[];
  onChange?: (value: EndFormOutput[]) => void;
  upstream: UpstreamOption[];
};

/** 结束节点的输出列表。value 是全部分组，增删改都通过 onChange 交回整份数组。 */
export default function EndOutputList({ id, value, onChange, upstream }: EndOutputListProps) {
  const items = value ?? [];

  return (
    <Card id={id} size="small">
      {items.map((item, index) => (
        <div key={index} className={styles.group}>
          <div className={styles.header}>
            <span className={styles.title}>
              {OUTPUT_GROUP_TITLE} {index + 1}
            </span>
            <Popconfirm
              title={DELETE_OUTPUT_CONFIRM}
              okText={DELETE_OUTPUT_LABEL}
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => onChange?.(items.filter((_, itemIndex) => itemIndex !== index))}
            >
              <Button
                type="text"
                danger
                shape="circle"
                icon={<DeleteOutlined />}
                aria-label={DELETE_OUTPUT_LABEL}
              />
            </Popconfirm>
          </div>
          <Card size="small">
            <div className={styles.field}>
              <span className={styles.fieldLabel}>{OUTPUT_NAME_LABEL}</span>
              <Input
                value={item.name}
                maxLength={40}
                onChange={(event) =>
                  onChange?.(replaceEndOutput(items, index, { name: event.target.value }))
                }
              />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>{OUTPUT_SOURCE_LABEL}</span>
              <FieldRefSelect
                value={item.source}
                options={upstream}
                onChange={(source) => onChange?.(replaceEndOutput(items, index, { source }))}
              />
            </div>
          </Card>
        </div>
      ))}
      <Button
        block
        variant="dashed"
        color="primary"
        className={styles.add}
        disabled={items.length >= END_OUTPUT_MAX}
        onClick={() =>
          onChange?.([
            ...items,
            {
              name: nextOutputName(items),
              source: { sourceNodeId: '', sourceField: '' },
            },
          ])
        }
      >
        {ADD_OUTPUT_LABEL}
      </Button>
    </Card>
  );
}
