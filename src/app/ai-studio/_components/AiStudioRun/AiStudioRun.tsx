'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button, Form, Input, Layout, Popconfirm, Spin, Typography } from 'antd';
import HeaderActions from '@/components/AppLayout/HeaderActions';
import { getStartVariableLabel } from '@/app/api/workflow/_shared/variable-label';
import {
  BACK_LABEL,
  CANCEL_LABEL,
  OVERWRITE_TITLE,
  RERUN_LABEL,
  RUN_LABEL,
  STOP_LABEL,
} from './constants';
import { useAiStudioRun } from './hooks/useAiStudioRun';
import RunSteps from './RunSteps/RunSteps';
import { startVariablesOf } from './utils';
import styles from './AiStudioRun.module.css';

type AiStudioRunProps = {
  studioId: string;
  taskId: string;
};

/** 使用页：左栏只放这次任务的开始节点输入，右栏是工作流走到的节点。 */
export default function AiStudioRun({ studioId, taskId }: AiStudioRunProps) {
  const run = useAiStudioRun(studioId, taskId);
  const [form] = Form.useForm<Record<string, string>>();
  const filledTask = useRef<string | null>(null);
  const detail = run.detail;
  const variables = detail ? startVariablesOf(detail) : [];
  const running = detail?.status === 'running';
  const produced = Boolean(detail && Object.keys(detail.nodeOutputs).length > 0);
  const [rerun, setRerun] = useState(produced);
  // 重新运行会先清空产出。运行中仍保持「重新运行」，避免按钮闪回「开始运行」。
  if (produced && !rerun) setRerun(true);
  if (!produced && !running && rerun) setRerun(false);
  const [confirmRun, setConfirmRun] = useState(false);
  const [sawConfirmRun, setSawConfirmRun] = useState(false);
  if (confirmRun && running && !sawConfirmRun) setSawConfirmRun(true);
  if (!confirmRun && sawConfirmRun) setSawConfirmRun(false);
  // 确认节点发起的运行结束后放开；没进入运行中之前先保持禁用。
  if (confirmRun && sawConfirmRun && !running) setConfirmRun(false);

  useEffect(() => {
    if (!detail || filledTask.current === detail.id) return;
    filledTask.current = detail.id;
    const inputs: Record<string, string> = {};
    for (const variable of startVariablesOf(detail)) {
      inputs[variable.key] = detail.inputs[variable.key] ?? '';
    }
    form.setFieldsValue(inputs);
  }, [detail, form]);

  const submit = (values: Record<string, string>) => {
    if (!detail) return;
    const inputs: Record<string, string> = {};
    for (const variable of variables) inputs[variable.key] = values[variable.key] ?? '';
    void run.start(inputs);
  };

  return (
    <Layout className={styles.page}>
      <Layout.Header className={styles.header}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          shape="circle"
          aria-label={BACK_LABEL}
          onClick={run.back}
        />
        <Typography.Title level={5} className={styles.title} ellipsis>
          {detail?.name || '任务'}
        </Typography.Title>
        <div className={styles.headerSpacer} />
        <HeaderActions />
      </Layout.Header>
      {run.loading ? (
        <div className={styles.loading}>
          <Spin />
        </div>
      ) : run.missing || !detail ? (
        <div className={styles.split}>
          <Button type="link" onClick={run.back}>
            任务不存在，返回列表
          </Button>
        </div>
      ) : (
        <Layout.Content className={styles.split}>
          <div className={styles.left}>
            <Form
              form={form}
              layout="vertical"
              onValuesChange={(_changed, values) => {
                if (running) return;
                const inputs: Record<string, string> = {};
                for (const variable of variables) {
                  inputs[variable.key] = values[variable.key] ?? '';
                }
                run.saveInputs(inputs);
              }}
              onFinish={submit}
            >
              {variables.map((variable) => (
                <Form.Item
                  key={variable.key}
                  name={variable.key}
                  label={getStartVariableLabel(variable)}
                  rules={
                    variable.required
                      ? [
                          {
                            required: true,
                            whitespace: true,
                            message: `请填写${getStartVariableLabel(variable)}`,
                          },
                        ]
                      : undefined
                  }
                >
                  {/* autoSize 会写入 resize:none 和 max-height，右下角拖动手柄会失效 */}
                  <Input.TextArea rows={2} disabled={running} placeholder="请输入" />
                </Form.Item>
              ))}
              <div className={styles.actions}>
                {rerun ? (
                  <Popconfirm
                    title={OVERWRITE_TITLE}
                    okText={RERUN_LABEL}
                    cancelText={CANCEL_LABEL}
                    onConfirm={() => form.submit()}
                  >
                    {/* 确认节点发起的运行只禁用这里，转圈留在该步骤的「运行」上 */}
                    <Button
                      type="primary"
                      loading={running && !confirmRun}
                      disabled={running || confirmRun}
                    >
                      {RERUN_LABEL}
                    </Button>
                  </Popconfirm>
                ) : (
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={running && !confirmRun}
                    disabled={running || confirmRun}
                  >
                    {RUN_LABEL}
                  </Button>
                )}
                <Button disabled={!running} onClick={() => void run.stop()}>
                  {STOP_LABEL}
                </Button>
              </div>
            </Form>
            {detail.error ? <p className={styles.error}>{detail.error}</p> : null}
          </div>
          <div className={styles.right}>
            <RunSteps
              detail={detail}
              busy={run.acting}
              onResume={(confirm) => {
                setConfirmRun(true);
                void run.resume(confirm).catch(() => setConfirmRun(false));
              }}
            />
          </div>
        </Layout.Content>
      )}
    </Layout>
  );
}
