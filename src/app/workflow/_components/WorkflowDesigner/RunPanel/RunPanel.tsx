import { Fragment, useRef, useState } from 'react';
import { Button, Form, Input, Popconfirm, Typography } from 'antd';
import type { StartVariable, WorkflowNodeKind } from '@/app/api/workflow/_shared/types';
import {
  displayedWordCount,
  wordCountText,
  type WordCountOutputSource,
} from '@/app/api/workflow/_shared/word-count';
import { getStartVariableLabel } from '@/app/api/workflow/_shared/variable-label';
import type { WorkflowPause, WorkflowResume } from '../hooks/useWorkflowRun';
import ConfirmCard from './ConfirmCard/ConfirmCard';
import { CANCEL_LABEL, OVERWRITE_TITLE, RERUN_LABEL, RUN_LABEL, STOP_LABEL } from './constants';
import RunOutputModal from './RunOutputModal/RunOutputModal';
import { buildConfirmCards, runBodyMode, runStatusSuffix, type ConfirmNodeRef } from './utils';
import styles from './RunPanel.module.css';

export type RunEntry = {
  nodeId: string;
  status: 'running' | 'done' | 'failed';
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
  /** 大模型节点是否开启字数统计；仅收录大模型节点。 */
  wordCountFlags: Record<string, boolean>;
  /** 结束节点的输出字段及其来源，用来决定成稿要不要计字。 */
  endOutputSources: Record<string, WordCountOutputSource[]>;
  confirmNodes: ConfirmNodeRef[];
  edges: { source: string; target: string }[];
  error: string | null;
  paused: WorkflowPause | null;
  onRun: (values: Record<string, string>) => void;
  onStop: () => void;
  onResume: (confirm: WorkflowResume) => void | Promise<void>;
};

/** 右侧运行区：先填开始节点输入，再按执行过程追加各节点状态。模型正文点标题看弹框；已经跑过的确认卡先锁住，重置后才能再改并继续。 */
export default function RunPanel({
  variables,
  inputs,
  onInput,
  running,
  entries,
  titles,
  kinds,
  wordCountFlags,
  endOutputSources,
  confirmNodes,
  edges,
  error,
  paused,
  onRun,
  onStop,
  onResume,
}: RunPanelProps) {
  const [form] = Form.useForm<Record<string, string>>();
  const produced = entries.length > 0;
  const [rerun, setRerun] = useState(produced);
  // 重新运行会先清空产出。运行中仍保持「重新运行」，避免按钮闪回「开始运行」。
  if (produced && !rerun) setRerun(true);
  if (!produced && !running && rerun) setRerun(false);
  const [openNodeId, setOpenNodeId] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [pendingNodeId, setPendingNodeId] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const pauseNodeId = paused?.nodeId ?? '';
  const [seenPause, setSeenPause] = useState<string | null>(null);
  if (pauseNodeId !== seenPause) {
    setSeenPause(pauseNodeId);
    if (pauseNodeId) setOpenIds((current) => new Set(current).add(pauseNodeId));
  }
  const cards = buildConfirmCards(confirmNodes, edges, entries, paused);
  const cardById = new Map(cards.map((card) => [card.nodeId, card]));
  const seenCards = new Set<string>();
  const rows: ({ kind: 'entry'; entry: RunEntry } | { kind: 'confirm'; nodeId: string })[] = [];
  for (const entry of entries) {
    if (cardById.has(entry.nodeId)) {
      seenCards.add(entry.nodeId);
      rows.push({ kind: 'confirm', nodeId: entry.nodeId });
    } else {
      rows.push({ kind: 'entry', entry });
    }
  }
  for (const card of cards) {
    if (!seenCards.has(card.nodeId)) rows.push({ kind: 'confirm', nodeId: card.nodeId });
  }
  const openEntry = openNodeId ? entries.find((entry) => entry.nodeId === openNodeId) : undefined;
  const openKind = openEntry ? kinds[openEntry.nodeId] : undefined;
  const openWordCount = openEntry
    ? displayedWordCount(
        wordCountText({
          kind: openKind,
          nodeId: openEntry.nodeId,
          text: openEntry.text,
          outputs: openEntry.outputs,
          flags: wordCountFlags,
          sources: endOutputSources[openEntry.nodeId],
        }),
      )
    : null;

  const resumeFrom = async (confirm: WorkflowResume) => {
    if (pendingRef.current || running) return;
    pendingRef.current = confirm.nodeId;
    setPendingNodeId(confirm.nodeId);
    try {
      await onResume(confirm);
    } finally {
      pendingRef.current = null;
      setPendingNodeId(null);
    }
  };

  const toggleConfirm = (nodeId: string) => {
    setOpenIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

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
            next[variable.key] = values[variable.key] ?? '';
          }
          onRun(next);
        }}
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
            <Input.TextArea autoSize={{ minRows: 2, maxRows: 6 }} />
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
              {/* 确认节点发起的运行只禁用这里，转圈留在那张卡的「运行」上 */}
              <Button
                type="primary"
                loading={running && pendingNodeId === null}
                disabled={running || pendingNodeId !== null}
              >
                {RERUN_LABEL}
              </Button>
            </Popconfirm>
          ) : (
            <Button
              type="primary"
              htmlType="submit"
              loading={running && pendingNodeId === null}
              disabled={running || pendingNodeId !== null}
            >
              {RUN_LABEL}
            </Button>
          )}
          <Button disabled={!running} onClick={onStop}>
            {STOP_LABEL}
          </Button>
        </div>
      </Form>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.log}>
        {rows.map((row) => {
          if (row.kind === 'confirm') {
            const card = cardById.get(row.nodeId);
            if (!card) return null;
            const name = titles[card.nodeId] ?? card.nodeId;
            return (
              <ConfirmCard
                key={card.nodeId}
                nodeId={card.nodeId}
                title={name}
                mode={card.mode}
                choices={card.choices}
                savedText={card.savedText}
                open={openIds.has(card.nodeId)}
                busy={pendingNodeId === card.nodeId}
                running={running || pendingNodeId !== null}
                settled={!card.active}
                onToggle={() => toggleConfirm(card.nodeId)}
                onResume={resumeFrom}
              />
            );
          }
          const entry = row.entry;
          const kind = kinds[entry.nodeId];
          const mode = runBodyMode(kind);
          const title = `${titles[entry.nodeId] ?? entry.nodeId}${runStatusSuffix(kind, entry.status)}`;
          return (
            <div key={entry.nodeId} className={styles.card}>
              {mode === 'modal' ? (
                <button
                  type="button"
                  className={`${styles.cardTitle} ${styles.cardToggle}`}
                  onClick={() => setOpenNodeId(entry.nodeId)}
                >
                  <span>{title}</span>
                  <span className={styles.cardHint}>查看</span>
                </button>
              ) : (
                <div className={styles.cardTitle}>{title}</div>
              )}
              {mode === 'plain' && entry.text ? (
                <pre className={styles.pre}>{entry.text}</pre>
              ) : null}
              {mode === 'plain' && entry.outputs && entry.status === 'done' && !entry.text ? (
                kinds[entry.nodeId] === 'start' ? (
                  variables.map((variable) => (
                    <div key={variable.key} className={styles.output}>
                      <div className={styles.outputLabel}>{getStartVariableLabel(variable)}</div>
                      {/* 换行用 br。pre-wrap 会让行数测量把四行撑高。 */}
                      <Typography.Paragraph
                        className={styles.paragraph}
                        ellipsis={{ rows: 4, expandable: 'collapsible' }}
                      >
                        {(entry.outputs?.[variable.key] ?? '').split('\n').map((line, index) => (
                          <Fragment key={index}>
                            {index > 0 ? <br /> : null}
                            {line}
                          </Fragment>
                        ))}
                      </Typography.Paragraph>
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
      <RunOutputModal
        open={Boolean(openEntry)}
        title={openEntry ? (titles[openEntry.nodeId] ?? openEntry.nodeId) : ''}
        markdown={openKind === 'llm' || openKind === 'end'}
        text={openEntry?.text ?? ''}
        wordCount={openWordCount}
        outputs={openEntry?.outputs}
        onClose={() => setOpenNodeId(null)}
      />
    </div>
  );
}
