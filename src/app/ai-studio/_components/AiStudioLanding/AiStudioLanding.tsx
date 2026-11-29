'use client';

import { useRef, useState } from 'react';
import { PlusOutlined } from '@ant-design/icons';
import { App, Card, Flex, Form, Input, Layout, Modal, Select, Spin, Typography } from 'antd';
import HeaderActions from '@/components/AppLayout/HeaderActions';
import AiStudioCard from './AiStudioCard/AiStudioCard';
import {
  AI_STUDIO_TITLE,
  CREATE_LABEL,
  CREATE_TITLE,
  DELETE_TITLE,
  NAME_LABEL,
  NAME_PLACEHOLDER,
  WORKFLOW_LABEL,
  WORKFLOW_TOOLTIP,
} from './constants';
import { useAiStudioLanding } from './hooks/useAiStudioLanding';
import styles from './AiStudioLanding.module.css';
import cardStyles from './AiStudioCard/AiStudioCard.module.css';

type CreateForm = { name: string; workflowId: string };

/** AI 工作室入口。最后一张虚线卡片用来绑定已有工作流。 */
export default function AiStudioLanding() {
  const { modal } = App.useApp();
  const landing = useAiStudioLanding();
  const [form] = Form.useForm<CreateForm>();
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const close = () => {
    setCreating(false);
    form.resetFields();
  };

  const submit = async () => {
    if (submittingRef.current) return;
    let values: CreateForm;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    // 成功会跳走，不在这里关掉 loading，否则请求返回后、页面还没换，按钮会先恢复可点。
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await landing.create(values.name.trim(), values.workflowId);
    } catch {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Layout className={styles.page}>
      <Layout.Header className={styles.header}>
        <Typography.Title level={5} className={styles.title}>
          {AI_STUDIO_TITLE}
        </Typography.Title>
        <div className={styles.headerSpacer} />
        <HeaderActions />
      </Layout.Header>
      <Layout.Content className={styles.content}>
        {landing.loading ? (
          <div className={styles.loading}>
            <Spin />
          </div>
        ) : (
          <Flex wrap gap={16} align="flex-start">
            {landing.items.map((item) => (
              <AiStudioCard
                key={item.id}
                item={item}
                onOpen={() => landing.open(item.id)}
                onDelete={() => {
                  modal.confirm({
                    title: DELETE_TITLE,
                    content: `确定删除「${item.name}」？绑定会解除。`,
                    okText: '删除',
                    cancelText: '取消',
                    okButtonProps: { danger: true },
                    onOk: () => landing.remove(item.id),
                  });
                }}
              />
            ))}
            <Card hoverable className={cardStyles.create} onClick={() => setCreating(true)}>
              <div className={cardStyles.createBody}>
                <PlusOutlined />
                <span>{CREATE_LABEL}</span>
              </div>
            </Card>
          </Flex>
        )}
      </Layout.Content>
      <Modal
        title={CREATE_TITLE}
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
          <Form.Item
            name="workflowId"
            label={WORKFLOW_LABEL}
            tooltip={WORKFLOW_TOOLTIP}
            rules={[{ required: true, message: '请选择工作流' }]}
          >
            <Select
              disabled={submitting}
              placeholder="请选择工作流"
              options={landing.workflows.map((item) => ({ value: item.id, label: item.name }))}
              notFoundContent="请先在 AI 工作流里创建"
            />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
