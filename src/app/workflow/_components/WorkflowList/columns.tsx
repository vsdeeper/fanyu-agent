import { Button, Popconfirm, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { WORKFLOW_BOUND_MESSAGE } from '@/app/api/workflow/_shared/constants';
import type { WorkflowListItem } from '@/app/api/workflow/_shared/types';
import styles from './columns.module.css';
import { formatUpdatedAt } from './utils';

export function createWorkflowColumns(actions: {
  onOpen: (item: WorkflowListItem) => void;
  onRename: (item: WorkflowListItem) => void;
  onDelete: (item: WorkflowListItem) => void;
}): ColumnsType<WorkflowListItem> {
  return [
    { title: '名称', dataIndex: 'name', ellipsis: true },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 200,
      render: (value: string) => formatUpdatedAt(value),
    },
    {
      title: '操作',
      width: 180,
      render: (_value, item) => (
        <div className={styles.actions}>
          <Button
            type="link"
            size="small"
            onClick={(event) => {
              event.stopPropagation();
              actions.onOpen(item);
            }}
          >
            打开
          </Button>
          {item.bound ? (
            <Tooltip title={WORKFLOW_BOUND_MESSAGE}>
              <span onClick={(event) => event.stopPropagation()}>
                <Button type="link" size="small" disabled>
                  重命名
                </Button>
              </span>
            </Tooltip>
          ) : (
            <Button
              type="link"
              size="small"
              onClick={(event) => {
                event.stopPropagation();
                actions.onRename(item);
              }}
            >
              重命名
            </Button>
          )}
          {item.bound ? (
            <Tooltip title={WORKFLOW_BOUND_MESSAGE}>
              <span onClick={(event) => event.stopPropagation()}>
                <Button type="link" size="small" danger disabled>
                  删除
                </Button>
              </span>
            </Tooltip>
          ) : (
            <Popconfirm
              title={`确定删除「${item.name}」？`}
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => actions.onDelete(item)}
            >
              <Button type="link" size="small" danger onClick={(event) => event.stopPropagation()}>
                删除
              </Button>
            </Popconfirm>
          )}
        </div>
      ),
    },
  ];
}
