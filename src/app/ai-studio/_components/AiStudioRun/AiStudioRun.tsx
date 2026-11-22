'use client';

import { useEffect, useRef } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { App, Button, Form, Input, Layout, Spin, Typography } from 'antd';
import ModeSwitch from '@/components/ModeSwitch';
import { getStartVariableLabel } from '@/app/api/workflow/_shared/variable-label';
import { BACK_LABEL, OVERWRITE_CONTENT, OVERWRITE_TITLE, RUN_LABEL, STOP_LABEL } from './constants';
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
  const { modal } = App.useApp();
  const run = useAiStudioRun(studioId, taskId);
  const [form] = Form.useForm<Record<string, string>>();
  const filledTask = useRef<string | null>(null);
  const detail = run.detail;
  const variables = detail ? startVariablesOf(detail) : [];
  const running = detail?.status === 'running';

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
    const go = () => void run.start(inputs);
    if (Object.keys(detail.nodeOutputs).length > 0) {
      modal.confirm({
        title: OVERWRITE_TITLE,
        content: OVERWRITE_CONTENT,
        okText: '继续运行',
        cancelText: '取消',
        onOk: go,
      });
      return;
    }
    go();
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
        <ModeSwitch />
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
                  <Input.TextArea
                    autoSize={{ minRows: 2, maxRows: 6 }}
                    disabled={running}
                    placeholder="请输入"
                  />
                </Form.Item>
              ))}
              <div className={styles.actions}>
                <Button type="primary" htmlType="submit" loading={running} disabled={running}>
                  {RUN_LABEL}
                </Button>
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
              onResume={(confirm) => void run.resume(confirm)}
            />
          </div>
        </Layout.Content>
      )}
    </Layout>
  );
}
