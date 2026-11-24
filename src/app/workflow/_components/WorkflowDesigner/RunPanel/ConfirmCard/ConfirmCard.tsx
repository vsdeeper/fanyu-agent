import { useState } from 'react';
import { Button, Input, Popconfirm } from 'antd';
import { composeChoiceText, type WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import { CONFIRM_NO_CHOICES_MESSAGE } from '@/app/api/workflow/_shared/constants';
import type { ConfirmMode } from '@/app/api/workflow/_shared/types';
import type { WorkflowResume } from '../../hooks/useWorkflowRun';
import { CANCEL_LABEL, CONFIRM_RERUN_TITLE, RESELECT_LABEL, RESUME_LABEL } from '../constants';
import styles from '../RunPanel.module.css';

type ConfirmCardProps = {
  nodeId: string;
  title: string;
  mode: ConfirmMode;
  choices: WorkflowChoice[];
  savedText: string;
  open: boolean;
  /** 这张卡正在运行，按钮上显示 loading。 */
  busy: boolean;
  /** 已有运行在进行，其他卡不能再点运行或重置。 */
  running: boolean;
  /** 已经从这张卡往下跑过，先锁住，重置后才能再改。 */
  settled: boolean;
  onToggle: () => void;
  onResume: (confirm: WorkflowResume) => void | Promise<void>;
};

function selectedOption(choices: WorkflowChoice[], savedText: string): string | undefined {
  const trimmed = savedText.trim();
  if (!trimmed) return undefined;
  return choices.find((choice) => composeChoiceText(choice) === trimmed)?.id;
}

/**
 * 确认卡只展开或收起。选择模式点选一项后运行，不提供编辑；
 * 文本模式保留可编辑的输入框。已经跑过的卡先锁住，重置后才能改并再次运行。
 */
export default function ConfirmCard({
  nodeId,
  title,
  mode,
  choices,
  savedText,
  open,
  busy,
  running,
  settled,
  onToggle,
  onResume,
}: ConfirmCardProps) {
  const draftKey = `${nodeId}:${mode}:${savedText}`;
  const [seenKey, setSeenKey] = useState(draftKey);
  const [optionId, setOptionId] = useState(() =>
    mode === 'choice' ? selectedOption(choices, savedText) : undefined,
  );
  const [confirmText, setConfirmText] = useState(() => (mode === 'text' ? savedText : ''));
  if (draftKey !== seenKey) {
    setSeenKey(draftKey);
    setOptionId(mode === 'choice' ? selectedOption(choices, savedText) : undefined);
    setConfirmText(mode === 'text' ? savedText : '');
  }
  const releaseKey = `${nodeId}:${String(settled)}:${savedText}`;
  const [seenRelease, setSeenRelease] = useState(releaseKey);
  const [released, setReleased] = useState(false);
  // 产出或是否已跑过变了就重新锁上，避免上一轮放开留到新结果上。
  if (releaseKey !== seenRelease) {
    setSeenRelease(releaseKey);
    setReleased(false);
  }

  const missingChoices = mode === 'choice' && choices.length === 0;
  const locked = busy || running || (settled && !released);
  const canResume = Boolean(
    !locked && !missingChoices && (mode === 'text' ? confirmText.trim() : optionId),
  );
  const confirmRerun = settled && released;

  /** 选择模式提交选中项的标题加完整说明，文本模式提交用户输入。 */
  const resumeText = (): string => {
    if (mode === 'text') return confirmText;
    const choice = choices.find((item) => item.id === optionId);
    return choice ? composeChoiceText(choice) : '';
  };

  const resume = () =>
    void onResume({
      nodeId,
      text: resumeText(),
      ...(optionId ? { optionId } : {}),
    });

  const runButton = (
    <Button
      type="primary"
      loading={busy}
      disabled={!canResume}
      onClick={confirmRerun ? undefined : resume}
    >
      {RESUME_LABEL}
    </Button>
  );

  return (
    <div className={styles.card}>
      <button
        type="button"
        className={`${styles.cardTitle} ${styles.cardToggle}`}
        aria-expanded={open}
        onClick={onToggle}
      >
        <span>{title}</span>
        <span className={styles.cardHint}>{open ? '收起' : '展开'}</span>
      </button>
      {open ? (
        <>
          {mode === 'choice' && choices.length > 0 ? (
            <div className={styles.choices}>
              {choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  className={
                    optionId === choice.id ? `${styles.choice} ${styles.choiceOn}` : styles.choice
                  }
                  disabled={locked}
                  onClick={() => setOptionId(choice.id)}
                >
                  <div className={styles.choiceTitle}>{choice.title}</div>
                  <div className={styles.choiceSummary}>{choice.summary}</div>
                </button>
              ))}
            </div>
          ) : null}
          {missingChoices ? <p className={styles.error}>{CONFIRM_NO_CHOICES_MESSAGE}</p> : null}
          {mode === 'text' ? (
            <Input.TextArea
              value={confirmText}
              rows={3}
              disabled={locked}
              onChange={(event) => setConfirmText(event.target.value)}
            />
          ) : null}
          <div className={styles.actions}>
            {confirmRerun ? (
              <Popconfirm
                title={CONFIRM_RERUN_TITLE}
                okText={RESUME_LABEL}
                cancelText={CANCEL_LABEL}
                onConfirm={resume}
              >
                {runButton}
              </Popconfirm>
            ) : (
              runButton
            )}
            {settled ? (
              <Button disabled={busy || running} onClick={() => setReleased(true)}>
                {RESELECT_LABEL}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
