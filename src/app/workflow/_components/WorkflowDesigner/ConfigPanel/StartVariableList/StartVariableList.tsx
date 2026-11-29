import { DeleteOutlined } from '@ant-design/icons';
import { Button, Card, Input, Popconfirm, Switch } from 'antd';
import { DEFAULT_START_VARIABLE_NAME } from '@/app/api/workflow/_shared/constants';
import type { StartVariable } from '@/app/api/workflow/_shared/types';
import {
  ADD_VARIABLE_LABEL,
  DELETE_VARIABLE_CONFIRM,
  DELETE_VARIABLE_LABEL,
  START_VARIABLE_MAX,
  VARIABLE_GROUP_TITLE,
  VARIABLE_KEY_LABEL,
  VARIABLE_NAME_LABEL,
  VARIABLE_NAME_MAX_LENGTH,
  VARIABLE_REQUIRED_LABEL,
} from './constants';
import styles from './StartVariableList.module.css';
import { nextVariableKey, replaceStartVariable } from './utils';

type StartVariableListProps = {
  id?: string;
  value?: StartVariable[];
  onChange?: (value: StartVariable[]) => void;
};

/** 开始节点的变量列表。value 是全部变量，增删改都通过 onChange 交回整份数组。 */
export default function StartVariableList({ id, value, onChange }: StartVariableListProps) {
  const items = value ?? [];

  return (
    <Card id={id} size="small">
      {items.map((item, index) => {
        const deleteButton = (
          <Button
            type="text"
            danger
            shape="circle"
            icon={<DeleteOutlined />}
            aria-label={DELETE_VARIABLE_LABEL}
            disabled={items.length <= 1}
          />
        );

        return (
          <div key={index} className={styles.group}>
            <div className={styles.header}>
              <span className={styles.title}>
                {VARIABLE_GROUP_TITLE} {index + 1}
              </span>
              {items.length <= 1 ? (
                deleteButton
              ) : (
                <Popconfirm
                  title={DELETE_VARIABLE_CONFIRM}
                  okText={DELETE_VARIABLE_LABEL}
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => onChange?.(items.filter((_, itemIndex) => itemIndex !== index))}
                >
                  {deleteButton}
                </Popconfirm>
              )}
            </div>
            <Card size="small">
              <div className={styles.field}>
                <span className={styles.fieldLabel}>{VARIABLE_KEY_LABEL}</span>
                <Input
                  value={item.key}
                  maxLength={32}
                  onChange={(event) =>
                    onChange?.(
                      replaceStartVariable(items, index, { key: event.target.value.trim() }),
                    )
                  }
                />
              </div>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>{VARIABLE_NAME_LABEL}</span>
                <Input
                  value={item.name}
                  maxLength={VARIABLE_NAME_MAX_LENGTH}
                  onChange={(event) =>
                    onChange?.(replaceStartVariable(items, index, { name: event.target.value }))
                  }
                />
              </div>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>{VARIABLE_REQUIRED_LABEL}</span>
                <Switch
                  checked={item.required}
                  onChange={(required) =>
                    onChange?.(replaceStartVariable(items, index, { required }))
                  }
                />
              </div>
            </Card>
          </div>
        );
      })}
      <Button
        block
        variant="dashed"
        color="primary"
        className={styles.add}
        disabled={items.length >= START_VARIABLE_MAX}
        onClick={() => {
          const key = nextVariableKey(items);
          onChange?.([...items, { key, name: DEFAULT_START_VARIABLE_NAME, required: false }]);
        }}
      >
        {ADD_VARIABLE_LABEL}
      </Button>
    </Card>
  );
}
