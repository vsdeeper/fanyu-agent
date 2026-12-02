import { Button, Popconfirm, Space, Tag, type TableColumnsType } from 'antd';
import type { BusinessAnalysisTaskListItem } from '@/app/api/studio/business-analysis/_shared/task-types';
import styles from './columns.module.css';
import { DELETE_CONFIRM_DESCRIPTION, DELETE_CONFIRM_TITLE, STEP_LABELS } from './constants';
import { formatTaskDateTime } from './utils';

/** 创建任务列表列定义，并将行操作回调注入操作列。 */
export function createTaskColumns({
  onEdit,
  onMaterial,
  onDelete,
}: {
  onEdit: (task: BusinessAnalysisTaskListItem) => void;
  onMaterial: (task: BusinessAnalysisTaskListItem) => void;
  onDelete: (task: BusinessAnalysisTaskListItem) => Promise<void>;
}): TableColumnsType<BusinessAnalysisTaskListItem> {
  return [
    {
      title: '任务名称',
      dataIndex: 'name',
      ellipsis: true,
    },
    {
      title: '已产出步骤',
      dataIndex: 'completedStepKeys',
      render: (_, task) =>
        task.completedStepKeys.length > 0 ? (
          <Space size={[4, 4]} wrap>
            {task.completedStepKeys.map((key) => (
              <Tag color="blue" key={key}>
                {STEP_LABELS[key]}
              </Tag>
            ))}
          </Space>
        ) : (
          '未开始'
        ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 180,
      render: (value: string) => formatTaskDateTime(value),
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      width: 180,
      render: (value: string) => formatTaskDateTime(value),
    },
    {
      title: '操作',
      key: 'actions',
      width: 190,
      render: (_, task) => (
        <div className={styles.actions}>
          <Button type="link" size="small" onClick={() => onEdit(task)}>
            编辑
          </Button>
          <Button type="link" size="small" onClick={() => onMaterial(task)}>
            物料编辑
          </Button>
          <Popconfirm
            title={DELETE_CONFIRM_TITLE}
            description={DELETE_CONFIRM_DESCRIPTION}
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete(task)}
          >
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </div>
      ),
    },
  ];
}
