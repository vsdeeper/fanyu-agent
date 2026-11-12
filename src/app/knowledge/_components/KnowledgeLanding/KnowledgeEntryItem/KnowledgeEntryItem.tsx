import { FileMarkdownOutlined, PictureOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Popconfirm, Tag, Typography } from 'antd';
import type { KnowledgeEntrySummary, KnowledgeSourceKind } from '@/app/api/knowledge/_shared/types';
import { DELETE_DESCRIPTION, DELETE_TITLE, SOURCE_KIND_LABEL } from '../constants';
import { formatKnowledgeTime } from '../utils';
import styles from './KnowledgeEntryItem.module.css';

export type KnowledgeEntryItemProps = {
  entry: KnowledgeEntrySummary;
  /** 检索结果的命中片段；列表模式不传，显示正文摘要 */
  snippet?: string;
  sourceKind?: KnowledgeSourceKind;
  onOpen: () => void;
  onEdit: () => void;
  /** 确认删除后调用；Popconfirm 等它结束再关闭 */
  onDelete: () => Promise<void>;
};

/** 一条知识库条目：标题、摘要或命中片段、附件数和更新时间，右下角是查看、编辑、删除。 */
export default function KnowledgeEntryItem({
  entry,
  snippet,
  sourceKind,
  onOpen,
  onEdit,
  onDelete,
}: KnowledgeEntryItemProps) {
  const text = snippet ?? entry.excerpt;

  return (
    <Card hoverable size="small" className={styles.card} onClick={onOpen}>
      <Flex vertical gap={6}>
        <Flex align="center" gap={8}>
          <Typography.Text strong ellipsis className={styles.title}>
            {entry.title}
          </Typography.Text>
          {sourceKind ? (
            <Tag className={styles.tag}>命中{SOURCE_KIND_LABEL[sourceKind]}</Tag>
          ) : null}
        </Flex>
        {text ? (
          <Typography.Paragraph type="secondary" ellipsis={{ rows: 2 }} className={styles.text}>
            {text}
          </Typography.Paragraph>
        ) : null}
        <Flex align="center" justify="space-between" gap={12}>
          <Flex align="center" gap={12} className={styles.meta}>
            <span>{formatKnowledgeTime(entry.updatedAt)}</span>
            {entry.imageCount > 0 ? (
              <span>
                <PictureOutlined /> {entry.imageCount}
              </span>
            ) : null}
            {entry.documentCount > 0 ? (
              <span>
                <FileMarkdownOutlined /> {entry.documentCount}
              </span>
            ) : null}
          </Flex>
          {/* Popconfirm 浮层经 portal 渲染，React 事件仍冒泡到这里；在此拦住，避免点按钮或确认框时打开详情 */}
          <Flex gap={4} className={styles.actions} onClick={(event) => event.stopPropagation()}>
            <Button type="text" size="small" onClick={onOpen}>
              查看
            </Button>
            <Button type="text" size="small" onClick={onEdit}>
              编辑
            </Button>
            <Popconfirm
              title={DELETE_TITLE}
              description={DELETE_DESCRIPTION}
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              placement="topRight"
              onConfirm={onDelete}
            >
              <Button type="text" size="small" danger>
                删除
              </Button>
            </Popconfirm>
          </Flex>
        </Flex>
      </Flex>
    </Card>
  );
}
