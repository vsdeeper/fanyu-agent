import { useState } from 'react';
import { Button, Form, Input } from 'antd';
import { composeChoiceText } from '@/app/api/workflow/_shared/choices';
import { CONFIRM_NO_CHOICES_MESSAGE } from '@/app/api/workflow/_shared/constants';
import type { StartVariable, WorkflowNodeKind } from '@/app/api/workflow/_shared/types';
import type { WorkflowPause, WorkflowResume } from '../hooks/useWorkflowRun';
import RunMarkdown from './RunMarkdown';
import { foldedLlmIds, type EndOutputRef } from './utils';
import styles from './RunPanel.module.css';

export type RunEntry = {
  nodeId: string;
  status: 'running' | 'done';
  text: string;
  outputs?: Record<string, string>;
};

type RunPanelProps = {
  variables: StartVariable[];
  inputs: Record<string, string>;
  onInput: (name: string, value: string) => void;
  running: boolean;
  entries: RunEntry[];
  titles: Record<string, string>;
  kinds: Record<string, WorkflowNodeKind>;
  endOutputs: EndOutputRef[];
  error: string | null;
  paused: WorkflowPause | null;
  onRun: (values: Record<string, string>) => void;
  onStop: () => void;
  onResume: (confirm: WorkflowResume) => void;
};

/** 右侧运行区：先填开始节点输入，再按执行过程追加各节点输出。大模型和结束节点的正文用 Markdown 展示。结束完成后，被引用的大模型正文只留在结束卡片。 */
export default function RunPanel({
  variables,
  inputs,
  onInput,
  running,
  entries,
  titles,
  kinds,
  endOutputs,
  error,
  paused,
  onRun,
  onStop,
  onResume,
}: RunPanelProps) {
  const [form] = Form.useForm<Record<string, string>>();
  const pauseKey = paused ? `${paused.runId}:${paused.nodeId}` : '';
  const [draftKey, setDraftKey] = useState(pauseKey);
  const [optionId, setOptionId] = useState<string>();
  const [confirmText, setConfirmText] = useState(paused?.mode === 'text' ? paused.preview : '');
  if (pauseKey !== draftKey) {
    setDraftKey(pauseKey);
    setOptionId(undefined);
    setConfirmText(paused?.mode === 'text' ? paused.preview : '');
  }
  const folded = foldedLlmIds(entries, kinds, endOutputs);
  const missingChoices = paused?.mode === 'choice' && paused.choices.length === 0;
  const showDraft = paused?.mode === 'text' || Boolean(optionId);
  const canResume = Boolean(
    paused &&
    !running &&
    !missingChoices &&
    confirmText.trim() &&
    (paused.mode === 'text' || optionId),
  );
  return (
    <div>
      <Form
        form={form}
        layout="vertical"
        className={styles.form}
        initialValues={inputs}
        onValuesChange={(changed) => {
          for (const [name, value] of Object.entries(changed)) {
            onInput(name, typeof value === 'string' ? value : '');
          }
        }}
        onFinish={(values) => {
          const next: Record<string, string> = {};
          for (const variable of variables) {
            next[variable.name] = values[variable.name] ?? '';
          }
          onRun(next);
        }}
      >
        {variables.map((variable) => (
          <Form.Item
            key={variable.name}
            name={variable.name}
            label={variable.name}
            rules={
              variable.required
                ? [{ required: true, whitespace: true, message: `请填写${variable.name}` }]
                : undefined
            }
          >
            <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
          </Form.Item>
        ))}
        <div className={styles.actions}>
          <Button type="primary" htmlType="submit" loading={running} disabled={running}>
            开始运行
          </Button>
          <Button disabled={!running} onClick={onStop}>
            停止
          </Button>
        </div>
      </Form>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.log}>
        {entries.map((entry) => {
          const kind = kinds[entry.nodeId];
          const markdown = kind === 'llm' || kind === 'end' || kind === 'confirm';
          const isFolded = folded.has(entry.nodeId);
          return (
            <div key={entry.nodeId} className={styles.card}>
              <div className={styles.cardTitle}>
                {titles[entry.nodeId] ?? entry.nodeId}
                {entry.status === 'running' ? ' · 运行中' : ''}
                {isFolded ? ' · 已完成' : ''}
              </div>
              {markdown && entry.text && !isFolded ? (
                <RunMarkdown content={entry.text} streaming={entry.status === 'running'} />
              ) : null}
              {!markdown && entry.text ? <pre className={styles.pre}>{entry.text}</pre> : null}
              {entry.outputs && entry.status === 'done' && !entry.text ? (
                markdown ? (
                  Object.entries(entry.outputs).map(([key, value]) => (
                    <div key={key} className={styles.output}>
                      <div className={styles.field}>{key}</div>
                      <RunMarkdown content={value} streaming={false} />
                    </div>
                  ))
                ) : (
                  <pre className={styles.pre}>
                    {Object.entries(entry.outputs)
                      .map(([key, value]) => `${key}: ${value}`)
                      .join('\n')}
                  </pre>
                )
              ) : null}
            </div>
          );
        })}
      </div>
      {paused ? (
        <div className={styles.pause}>
          <div className={styles.cardTitle}>{titles[paused.nodeId] ?? '确认'}</div>
          {paused.mode === 'choice' && paused.choices.length > 0 ? (
            <div className={styles.choices}>
              {paused.choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  className={
                    optionId === choice.id ? `${styles.choice} ${styles.choiceOn}` : styles.choice
                  }
                  onClick={() => {
                    setOptionId(choice.id);
                    setConfirmText(composeChoiceText(choice));
                  }}
                >
                  <div className={styles.choiceTitle}>{choice.title}</div>
                  <div className={styles.choiceDetail}>{choice.detail}</div>
                </button>
              ))}
            </div>
          ) : null}
          {missingChoices ? <p className={styles.error}>{CONFIRM_NO_CHOICES_MESSAGE}</p> : null}
          {showDraft ? (
            <Input.TextArea
              value={confirmText}
              autoSize={{ minRows: 3, maxRows: 8 }}
              onChange={(event) => setConfirmText(event.target.value)}
            />
          ) : null}
          <div className={styles.actions}>
            <Button
              type="primary"
              disabled={!canResume}
              onClick={() =>
                onResume({
                  text: confirmText,
                  ...(optionId ? { optionId } : {}),
                })
              }
            >
              继续
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
