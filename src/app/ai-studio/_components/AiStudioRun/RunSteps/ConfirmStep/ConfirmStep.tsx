import { useState } from 'react';
import { Button, Input } from 'antd';
import { composeChoiceText, type WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import { CONFIRM_NO_CHOICES_MESSAGE } from '@/app/api/workflow/_shared/constants';
import type { ConfirmMode } from '@/app/api/workflow/_shared/types';
import { RESUME_LABEL } from '../../constants';
import styles from './ConfirmStep.module.css';

type ConfirmStepProps = {
  nodeId: string;
  mode: ConfirmMode;
  choices: WorkflowChoice[];
  savedText: string;
  busy: boolean;
  running: boolean;
  onResume: (confirm: { nodeId: string; text: string; optionId?: string }) => void;
};

function selectedOption(choices: WorkflowChoice[], savedText: string): string | undefined {
  const trimmed = savedText.trim();
  if (!trimmed) return undefined;
  return choices.find((choice) => composeChoiceText(choice) === trimmed)?.id;
}

/**
 * 确认步骤里的选择或全文。选择模式点选一项后直接继续，不提供编辑；
 * 文本模式保留可编辑的输入框。提交后从该节点继续。
 */
export default function ConfirmStep({
  nodeId,
  mode,
  choices,
  savedText,
  busy,
  running,
  onResume,
}: ConfirmStepProps) {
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

  const missingChoices = mode === 'choice' && choices.length === 0;
  const locked = busy || running;
  const canResume = Boolean(
    !locked && !missingChoices && (mode === 'text' ? confirmText.trim() : optionId),
  );

  /** 选择模式提交选中项的标题加完整说明，文本模式提交用户输入。 */
  const resumeText = (): string => {
    if (mode === 'text') return confirmText;
    const choice = choices.find((item) => item.id === optionId);
    return choice ? composeChoiceText(choice) : '';
  };

  return (
    <div>
      {mode === 'choice' && choices.length > 0 ? (
        <div>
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
        <Button
          type="primary"
          loading={busy}
          disabled={!canResume}
          onClick={() =>
            onResume({
              nodeId,
              text: resumeText(),
              ...(optionId ? { optionId } : {}),
            })
          }
        >
          {RESUME_LABEL}
        </Button>
      </div>
    </div>
  );
}
