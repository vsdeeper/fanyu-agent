import { Steps } from 'antd';
import type { AiStudioTaskDetail } from '@/app/api/ai-studio/_shared/types';
import { EMPTY_STEPS, RUNNING_HINT } from '../constants';
import { buildRunSteps } from '../utils';
import ConfirmStep from './ConfirmStep/ConfirmStep';
import StepMarkdown from './StepMarkdown/StepMarkdown';
import styles from './RunSteps.module.css';

type RunStepsProps = {
  detail: AiStudioTaskDetail;
  busy: boolean;
  onResume: (confirm: { nodeId: string; text: string; optionId?: string }) => void;
};

function lastFinished(steps: { status: string }[]): number {
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (steps[index]?.status === 'finish') return index;
  }
  return -1;
}

/** 竖直步骤。默认列出工作流全部节点，确认节点走到后再内嵌确认卡。 */
export default function RunSteps({ detail, busy, onResume }: RunStepsProps) {
  const steps = buildRunSteps(detail);
  if (steps.length === 0) return <p className={styles.output}>{EMPTY_STEPS}</p>;
  const processIndex = steps.findIndex((step) => step.status === 'process');
  const finishIndex = lastFinished(steps);
  const current = processIndex >= 0 ? processIndex : finishIndex;
  const running = detail.status === 'running';

  return (
    <Steps
      orientation="vertical"
      ellipsis={false}
      size="small"
      current={current}
      status={processIndex >= 0 ? 'process' : finishIndex >= 0 ? 'finish' : 'wait'}
      items={steps.map((step) => ({
        title:
          step.wordCount != null ? (
            <span>
              {step.title}
              <span className={styles.wordCount}>共 {step.wordCount} 字</span>
            </span>
          ) : (
            step.title
          ),
        status: step.status,
        content: step.confirm ? (
          <ConfirmStep
            nodeId={step.nodeId}
            mode={step.confirm.mode}
            choices={step.confirm.choices}
            savedText={step.confirm.savedText}
            settled={step.confirm.settled}
            busy={busy}
            running={running || busy}
            onResume={onResume}
          />
        ) : step.audios.length > 0 ? (
          <div>
            {step.audios.map((audio) => (
              <div key={audio.url}>
                {audio.name ? <div className={styles.output}>{audio.name}</div> : null}
                <audio controls preload="none" src={audio.url} />
              </div>
            ))}
            {step.markdown && step.text ? (
              <StepMarkdown content={step.text} streaming={step.streaming} />
            ) : step.text ? (
              <p className={styles.output}>{step.text}</p>
            ) : null}
          </div>
        ) : step.markdown && step.text ? (
          <StepMarkdown content={step.text} streaming={step.streaming} />
        ) : step.text || step.status === 'process' ? (
          <p className={styles.output}>
            {step.text || (step.status === 'process' ? RUNNING_HINT : '')}
          </p>
        ) : null,
      }))}
    />
  );
}
