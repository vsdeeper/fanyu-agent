import { DeleteOutlined, DeploymentUnitOutlined } from '@ant-design/icons';
import { Button, Card } from 'antd';
import type { AiStudioListItem } from '@/app/api/ai-studio/_shared/types';
import styles from './AiStudioCard.module.css';

type AiStudioCardProps = {
  item: AiStudioListItem;
  onOpen: () => void;
  onDelete: () => void;
};

/** 已绑定工作流的工作室卡片。说明行是工作流名称。 */
export default function AiStudioCard({ item, onOpen, onDelete }: AiStudioCardProps) {
  return (
    <Card hoverable className={styles.card} variant="borderless" onClick={onOpen}>
      <Button
        type="text"
        danger
        shape="circle"
        className={styles.remove}
        style={{ position: 'absolute', top: 8, right: 8 }}
        icon={<DeleteOutlined />}
        aria-label={`删除${item.name}`}
        onClick={(event) => {
          event.stopPropagation();
          onDelete();
        }}
      />
      <div className={styles.body}>
        <span className={styles.icon}>
          <DeploymentUnitOutlined />
        </span>
        <div className={styles.contentWrapper}>
          <div className={styles.title}>{item.name}</div>
          <div className={styles.description} title={item.workflowName}>
            {item.workflowName}
          </div>
        </div>
      </div>
    </Card>
  );
}
