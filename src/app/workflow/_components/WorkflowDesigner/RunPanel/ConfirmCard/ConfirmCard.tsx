import { useState } from 'react';
import { Button, Input } from 'antd';
import { composeChoiceText, type WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import { CONFIRM_NO_CHOICES_MESSAGE } from '@/app/api/workflow/_shared/constants';
import type { ConfirmMode } from '@/app/api/workflow/_shared/types';
import type { WorkflowResume } from '../../hooks/useWorkflowRun';
import styles from '../RunPanel.module.css';

type ConfirmCardProps = {
  nodeId: string;
  title: string;
  mode: ConfirmMode;
  choices: WorkflowChoice[];
  savedText: string;
  open: boolean;
  /** 这张卡正在继续，按钮上显示 loading。 */
  busy: boolean;
  /** 已有运行在进行，其他卡不能再点继续。 */
  running: boolean;
  onToggle: () => void;
  onResume: (confirm: WorkflowResume) => void | Promise<void>;
};

function selectedOption(choices: WorkflowChoice[], savedText: string): string | undefined {
  const trimmed = savedText.trim();
  if (!trimmed) return undefined;
  return choices.find((choice) => composeChoiceText(choice) === trimmed)?.id;
}

/**
 * 确认卡只展开或收起，展开后可以改选并从该节点继续。
 * 已经写过的选项按正文对上，对不上就等用户再点一次。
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
  onToggle,
  onResume,
}: ConfirmCardProps) {
  const draftKey = `${nodeId}:${mode}:${savedText}`;
  const [seenKey, setSeenKey] = useState(draftKey);
  const [optionId, setOptionId] = useState(() =>
    mode === 'choice' ? selectedOption(choices, savedText) : undefined,
  );
  const [confirmText, setConfirmText] = useState(() => {
    if (mode === 'text') return savedText;
    const matched = selectedOption(choices, savedText);
    const choice = choices.find((item) => item.id === matched);
    return choice ? composeChoiceText(choice) : '';
  });
  if (draftKey !== seenKey) {
    setSeenKey(draftKey);
    const matched = mode === 'choice' ? selectedOption(choices, savedText) : undefined;
    const choice = choices.find((item) => item.id === matched);
    setOptionId(matched);
    setConfirmText(mode === 'text' ? savedText : choice ? composeChoiceText(choice) : '');
  }

  const missingChoices = mode === 'choice' && choices.length === 0;
  const showDraft = mode === 'text' || Boolean(optionId);
  const canResume = Boolean(
    !busy && !running && !missingChoices && confirmText.trim() && (mode === 'text' || optionId),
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
              loading={busy}
              disabled={!canResume}
              onClick={() =>
                void onResume({
                  nodeId,
                  text: confirmText,
                  ...(optionId ? { optionId } : {}),
                })
              }
            >
              继续
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}
