import { Button, Popconfirm } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { AI_STUDIO_TASK_STATUS_LABEL } from '@/app/api/ai-studio/_shared/constants';
import type { AiStudioTaskListItem } from '@/app/api/ai-studio/_shared/types';
import styles from './columns.module.css';
import { DELETE_TITLE } from './constants';
import { formatUpdatedAt } from './utils';

export function createTaskColumns(actions: {
  onOpen: (item: AiStudioTaskListItem) => void;
  onDelete: (item: AiStudioTaskListItem) => void;
}): ColumnsType<AiStudioTaskListItem> {
  return [
    { title: '名称', dataIndex: 'name', ellipsis: true },
    {
      title: '状态',
      dataIndex: 'status',
      width: 120,
      render: (value: AiStudioTaskListItem['status']) => AI_STUDIO_TASK_STATUS_LABEL[value],
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 200,
      render: (value: string) => formatUpdatedAt(value),
    },
    {
      title: '操作',
      width: 140,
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
          <Popconfirm
            title={DELETE_TITLE}
            description={
              item.status === 'running'
                ? `「${item.name}」正在运行，删除会停止它。确定删除？`
                : `确定删除「${item.name}」？`
            }
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => actions.onDelete(item)}
          >
            <Button type="link" size="small" danger onClick={(event) => event.stopPropagation()}>
              删除
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ];
}
