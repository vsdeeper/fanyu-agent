'use client';

import { useState } from 'react';
import { ReloadOutlined } from '@ant-design/icons';
import { App, Button, Card, Empty, Form, Input, Layout, Modal, Table, Typography } from 'antd';
import HeaderActions from '@/components/AppLayout/HeaderActions';
import type { WorkflowListItem } from '@/app/api/workflow/_shared/types';
import { createWorkflowColumns } from './columns';
import {
  CREATE_LABEL,
  EMPTY_DESCRIPTION,
  EMPTY_SEARCH_DESCRIPTION,
  LIST_TITLE,
  NAME_LABEL,
  QUERY_BUTTON,
  REFRESH_LABEL,
  RESET_BUTTON,
  SEARCH_NAME_PLACEHOLDER,
} from './constants';
import { useWorkflowList } from './hooks/useWorkflowList';
import styles from './WorkflowList.module.css';

type NameForm = { name: string };

/** 工作流列表：按名称区分多条流程，点开进入各自的画布。 */
export default function WorkflowList() {
  const { modal } = App.useApp();
  const list = useWorkflowList();
  const [form] = Form.useForm<NameForm>();
  const [searchForm] = Form.useForm<{ name?: string }>();
  const [keyword, setKeyword] = useState<string>();
  const [editing, setEditing] = useState<WorkflowListItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const closeModal = () => {
    setCreating(false);
    setEditing(null);
    form.resetFields();
  };

  const submit = async () => {
    const values = await form.validateFields();
    setSubmitting(true);
    try {
      if (editing) {
        await list.rename(editing.id, values.name.trim());
        closeModal();
      } else {
        await list.create(values.name.trim());
      }
    } catch {
      /* api-client 已提示 */
    } finally {
      setSubmitting(false);
    }
  };

  const columns = createWorkflowColumns({
    onOpen: list.open,
    onRename: (item) => {
      setEditing(item);
    },
    onDelete: (item) => {
      modal.confirm({
        title: '删除工作流',
        content: `确定删除「${item.name}」？`,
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
        <Typography.Title level={5} className={styles.title}>
          {LIST_TITLE}
        </Typography.Title>
        <div className={styles.headerSpacer} />
        <HeaderActions />
      </Layout.Header>
      <Layout.Content className={styles.content}>
        <Card className={styles.searchCard} variant="borderless">
          <Form
            form={searchForm}
            layout="inline"
            className={styles.searchForm}
            onFinish={(values) => {
              const name = values.name?.trim() || undefined;
              setKeyword(name);
              void list.search(name);
            }}
          >
            <Form.Item name="name" label={NAME_LABEL}>
              <Input
                allowClear
                placeholder={SEARCH_NAME_PLACEHOLDER}
                className={styles.searchInput}
              />
            </Form.Item>
            <div className={styles.searchActions}>
              <Button
                onClick={() => {
                  searchForm.resetFields();
                  setKeyword(undefined);
                  void list.search(undefined);
                }}
              >
                {RESET_BUTTON}
              </Button>
              <Button type="primary" htmlType="submit">
                {QUERY_BUTTON}
              </Button>
            </div>
          </Form>
        </Card>
        <Card className={styles.tableCard} variant="borderless">
          <div className={styles.toolbar}>
            <Button type="primary" onClick={() => setCreating(true)}>
              {CREATE_LABEL}
            </Button>
            <Button
              type="text"
              icon={<ReloadOutlined />}
              aria-label={REFRESH_LABEL}
              onClick={() => void list.reload()}
            />
          </div>
          <Table
            rowKey="id"
            loading={list.loading}
            columns={columns}
            dataSource={list.items}
            pagination={false}
            locale={{
              emptyText: (
                <Empty description={keyword ? EMPTY_SEARCH_DESCRIPTION : EMPTY_DESCRIPTION} />
              ),
            }}
            onRow={(item) => ({
              onClick: () => list.open(item),
            })}
          />
        </Card>
      </Layout.Content>
      <Modal
        title={editing ? '重命名' : CREATE_LABEL}
        open={creating || Boolean(editing)}
        confirmLoading={submitting}
        okText={editing ? '保存' : '创建'}
        cancelText="取消"
        destroyOnHidden
        onCancel={closeModal}
        onOk={() => void submit()}
      >
        {/* 实例在弹层外。提前 setFieldsValue 时 Form 还没挂上，会警告未连接。
            destroyOnHidden 只卸字段，store 仍会盖住下一次 initialValues，关掉时要清空。 */}
        <Form
          form={form}
          layout="vertical"
          preserve={false}
          clearOnDestroy
          initialValues={{ name: editing?.name ?? '' }}
        >
          <Form.Item
            name="name"
            label={NAME_LABEL}
            rules={[{ required: true, whitespace: true, message: '请填写名称' }]}
          >
            <Input maxLength={40} placeholder="未命名工作流" />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
