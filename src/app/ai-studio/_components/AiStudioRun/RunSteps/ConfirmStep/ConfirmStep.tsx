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

/** 确认步骤里的选择或全文。提交后从该节点继续。 */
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
            onResume({
              nodeId,
              text: confirmText,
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
