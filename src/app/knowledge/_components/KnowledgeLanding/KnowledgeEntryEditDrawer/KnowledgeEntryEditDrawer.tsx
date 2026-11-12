import { Button, Drawer, Flex, Form, Input, Spin } from 'antd';
import {
  KNOWLEDGE_CONTENT_MAX_CHARS,
  KNOWLEDGE_TITLE_MAX_CHARS,
} from '@/app/api/knowledge/_shared/constants';
import { CONTENT_TOOLTIP, EDIT_FORM_ID, EDIT_TITLE, TITLE_TOOLTIP } from './constants';
import { useKnowledgeEntryEdit } from './hooks/useKnowledgeEntryEdit';
import styles from './KnowledgeEntryEditDrawer.module.css';

export type KnowledgeEntryEditDrawerProps = {
  entryId: string | null;
  onClose: () => void;
  /** 保存成功后通知列表和查看抽屉刷新 */
  onSaved: () => void;
};

/** 编辑抽屉：标题和助手回答的 Markdown 原文。可以叠在查看抽屉上方，两者互不影响。 */
export default function KnowledgeEntryEditDrawer({
  entryId,
  onClose,
  onSaved,
}: KnowledgeEntryEditDrawerProps) {
  const edit = useKnowledgeEntryEdit({ entryId, onSaved, onClose });
  const { entry } = edit;

  return (
    <Drawer
      open={Boolean(entryId)}
      size="large"
      onClose={edit.close}
      destroyOnHidden
      classNames={{ body: styles.body }}
      title={<span className={styles.title}>{EDIT_TITLE}</span>}
      footer={
        <Flex justify="flex-end" gap={8}>
          <Button onClick={edit.close}>取消</Button>
          <Button
            type="primary"
            htmlType="submit"
            form={EDIT_FORM_ID}
            loading={edit.saving}
            disabled={!entry}
          >
            保存
          </Button>
        </Flex>
      }
    >
      {edit.loading || !entry ? (
        <div className={styles.loading}>
          <Spin />
        </div>
      ) : (
        // 按 id + 更新时间重新挂载，每次都是新的表单 store，保存后再进来能拿到最新内容
        <Form
          key={`${entry.id}:${entry.updatedAt}`}
          id={EDIT_FORM_ID}
          layout="vertical"
          className={styles.form}
          initialValues={{ title: entry.title, content: entry.content }}
          onValuesChange={edit.handleValuesChange}
          onFinish={edit.finish}
        >
          <Form.Item
            label="标题"
            name="title"
            tooltip={TITLE_TOOLTIP}
            rules={[{ required: true, whitespace: true, message: '请填写标题' }]}
          >
            <Input maxLength={KNOWLEDGE_TITLE_MAX_CHARS} showCount />
          </Form.Item>
          <Form.Item
            label="内容"
            name="content"
            tooltip={CONTENT_TOOLTIP}
            className={styles.contentItem}
          >
            <Input.TextArea className={styles.textarea} maxLength={KNOWLEDGE_CONTENT_MAX_CHARS} />
          </Form.Item>
        </Form>
      )}
    </Drawer>
  );
}
