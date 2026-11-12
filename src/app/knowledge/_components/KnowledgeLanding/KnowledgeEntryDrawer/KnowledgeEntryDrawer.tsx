import { useRouter } from 'next/navigation';
import { FileMarkdownOutlined } from '@ant-design/icons';
import { XMarkdown } from '@ant-design/x-markdown';
import '@ant-design/x-markdown/themes/light.css';
import '@ant-design/x-markdown/themes/dark.css';
// XMarkdown 主题变量覆写层（全局共用）；必须紧跟主题 CSS 之后引入保证覆盖，勿移入 global.css
import '@/lib/theme/XMarkdownTheme.css';
import { Button, Drawer, Flex, Image, Popconfirm, Spin, Tooltip, Typography } from 'antd';
import { useThemeMode } from '@/components/theme';
import { DELETE_DESCRIPTION, DELETE_TITLE } from '../constants';
import { formatBytes, formatKnowledgeTime } from '../utils';
import {
  CHAT_DELETED_TOOLTIP,
  IMAGE_SIZE,
  MARKDOWN_COMPONENTS,
  MARKDOWN_STREAMING_OFF,
  VIEW_CHAT_LABEL,
} from './constants';
import { useKnowledgeEntry } from './hooks/useKnowledgeEntry';
import styles from './KnowledgeEntryDrawer.module.css';

export type KnowledgeEntryDrawerProps = {
  entryId: string | null;
  /** 编辑抽屉保存后递增，据此重新读取 */
  version: number;
  onClose: () => void;
  /** 打开编辑抽屉，叠在查看抽屉上方，两者互不影响 */
  onEdit: (id: string) => void;
  /** 删除后通知列表刷新 */
  onChanged: () => void;
};

/** 查看抽屉：正文、图片、文档、来源链接；右下角可跳回原对话、编辑、删除。 */
export default function KnowledgeEntryDrawer({
  entryId,
  version,
  onClose,
  onEdit,
  onChanged,
}: KnowledgeEntryDrawerProps) {
  const router = useRouter();
  const { mode } = useThemeMode();
  const { entry, loading, remove } = useKnowledgeEntry(entryId, version);

  const images = entry?.assets.filter((asset) => asset.kind === 'image') ?? [];
  const documents = entry?.assets.filter((asset) => asset.kind === 'document') ?? [];

  const handleDelete = async () => {
    try {
      await remove();
    } catch {
      // 失败提示已由 api-client 弹出，抽屉保持打开
      return;
    }
    onChanged();
    onClose();
  };

  const viewChat = (
    <Button
      disabled={!entry?.chatExists}
      onClick={() => entry && router.push(`/chat/${encodeURIComponent(entry.chatId)}`)}
    >
      {VIEW_CHAT_LABEL}
    </Button>
  );

  return (
    <Drawer
      open={Boolean(entryId)}
      size="large"
      onClose={onClose}
      destroyOnHidden
      title={entry ? <span className={styles.title}>{entry.title}</span> : null}
      footer={
        entry ? (
          <Flex justify="flex-end" gap={8}>
            {entry.chatExists ? (
              viewChat
            ) : (
              <Tooltip title={CHAT_DELETED_TOOLTIP}>{viewChat}</Tooltip>
            )}
            <Button onClick={() => onEdit(entry.id)}>编辑</Button>
            <Popconfirm
              title={DELETE_TITLE}
              description={DELETE_DESCRIPTION}
              okText="删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              placement="topRight"
              onConfirm={handleDelete}
            >
              <Button danger>删除</Button>
            </Popconfirm>
          </Flex>
        ) : null
      }
    >
      {loading || !entry ? (
        <div className={styles.loading}>
          <Spin />
        </div>
      ) : (
        <Flex vertical gap={20}>
          <Typography.Text type="secondary" className={styles.meta}>
            添加于 {formatKnowledgeTime(entry.createdAt)}
            {entry.updatedAt !== entry.createdAt
              ? `，更新于 ${formatKnowledgeTime(entry.updatedAt)}`
              : ''}
          </Typography.Text>

          {entry.question ? (
            <div className={styles.question}>
              <Typography.Text type="secondary">提问</Typography.Text>
              <Typography.Paragraph className={styles.questionText}>
                {entry.question}
              </Typography.Paragraph>
            </div>
          ) : null}

          {entry.content ? (
            <XMarkdown
              className={`${mode === 'dark' ? 'x-markdown-dark' : 'x-markdown-light'} ${styles.markdown}`}
              content={entry.content}
              components={MARKDOWN_COMPONENTS}
              paragraphTag="div"
              openLinksInNewTab
              escapeRawHtml
              streaming={MARKDOWN_STREAMING_OFF}
            />
          ) : null}

          {images.length ? (
            <Image.PreviewGroup>
              <Flex wrap gap={8}>
                {images.map((image) => (
                  <Image
                    key={image.id}
                    src={image.url}
                    alt={image.description || image.fileName}
                    width={IMAGE_SIZE}
                    height={IMAGE_SIZE}
                    className={styles.image}
                  />
                ))}
              </Flex>
            </Image.PreviewGroup>
          ) : null}

          {documents.length ? (
            <Flex vertical gap={8}>
              {documents.map((doc) => (
                <a key={doc.id} href={doc.url} download={doc.fileName} className={styles.doc}>
                  <FileMarkdownOutlined className={styles.docIcon} />
                  <span className={styles.docName}>{doc.fileName}</span>
                  <Typography.Text type="secondary">{formatBytes(doc.byteSize)}</Typography.Text>
                </a>
              ))}
            </Flex>
          ) : null}

          {entry.sources.length ? (
            <div>
              <Typography.Text type="secondary">参考来源</Typography.Text>
              <ul className={styles.sources}>
                {entry.sources.map((source) => (
                  <li key={source.url}>
                    <Typography.Link href={source.url} target="_blank" rel="noreferrer">
                      {source.title}
                    </Typography.Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Flex>
      )}
    </Drawer>
  );
}
