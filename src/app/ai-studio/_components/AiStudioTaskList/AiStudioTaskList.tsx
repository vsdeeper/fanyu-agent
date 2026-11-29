'use client';

import { useRef, useState } from 'react';
import { ArrowLeftOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Card, Empty, Form, Input, Layout, Modal, Table, Typography } from 'antd';
import HeaderActions from '@/components/AppLayout/HeaderActions';
import { createTaskColumns } from './columns';
import { BACK_LABEL, CREATE_LABEL, DELETE_TITLE, NAME_LABEL, NAME_PLACEHOLDER } from './constants';
import { useAiStudioTaskList } from './hooks/useAiStudioTaskList';
import styles from './AiStudioTaskList.module.css';

type NameForm = { name: string };

/** 某个 AI 工作室的任务列表。点一行进入使用页。 */
export default function AiStudioTaskList({ studioId }: { studioId: string }) {
  const { modal } = App.useApp();
  const list = useAiStudioTaskList(studioId);
  const [form] = Form.useForm<NameForm>();
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const close = () => {
    setCreating(false);
    form.resetFields();
  };

  const submit = async () => {
    if (submittingRef.current) return;
    let values: NameForm;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    // 成功会跳走，不在这里关掉 loading，否则请求返回后、页面还没换，按钮会先恢复可点。
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await list.create(values.name.trim());
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const columns = createTaskColumns({
    onOpen: (item) => list.open(item.id),
    onDelete: (item) => {
      modal.confirm({
        title: DELETE_TITLE,
        content:
          item.status === 'running'
            ? `「${item.name}」正在运行，删除会停止它。确定删除？`
            : `确定删除「${item.name}」？`,
        okText: '删除',
        cancelText: '取消',
        okButtonProps: { danger: true },
        onOk: () => list.remove(item.id),
      });
    },
  });

  return (
    <Layout className={styles.page}>
      <Layout.Header className={styles.header}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          shape="circle"
          aria-label={BACK_LABEL}
          onClick={list.back}
        />
        <Typography.Title level={5} className={styles.title}>
          {list.missing ? 'AI 工作室' : list.studioName || '任务'}
        </Typography.Title>
        <div className={styles.headerSpacer} />
        <HeaderActions />
      </Layout.Header>
      <Layout.Content className={styles.content}>
        {list.missing ? (
          <Button type="link" onClick={list.back}>
            AI 工作室不存在，返回
          </Button>
        ) : (
          <Card variant="borderless">
            <div className={styles.toolbar}>
              <Button type="primary" onClick={() => setCreating(true)}>
                {CREATE_LABEL}
              </Button>
              <Button
                type="text"
                icon={<ReloadOutlined />}
                aria-label="刷新"
                onClick={() => void list.reload()}
              />
            </div>
            <Table
              rowKey="id"
              loading={list.loading}
              columns={columns}
              dataSource={list.items}
              pagination={false}
              locale={{ emptyText: <Empty description="还没有任务" /> }}
              onRow={(item) => ({
                onClick: () => list.open(item.id),
              })}
            />
          </Card>
        )}
      </Layout.Content>
      <Modal
        title={CREATE_LABEL}
        open={creating}
        confirmLoading={submitting}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
        onCancel={close}
        onOk={() => void submit()}
      >
        <Form form={form} layout="vertical" preserve={false} clearOnDestroy>
          <Form.Item
            name="name"
            label={NAME_LABEL}
            rules={[{ required: true, whitespace: true, message: '请填写名称' }]}
          >
            <Input maxLength={40} placeholder={NAME_PLACEHOLDER} disabled={submitting} />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
