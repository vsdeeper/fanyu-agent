import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import { renderWithProviders } from '../../../../../../../test/helpers/render';
import { CONFIRM_RERUN_TITLE } from '../../constants';
import styles from './ConfirmStep.module.css';
import ConfirmStep from './ConfirmStep';

const CHOICES: WorkflowChoice[] = [
  { id: 'a', title: '甲', summary: '摘要甲', detail: '详甲' },
  { id: 'b', title: '乙', summary: '摘要乙', detail: '详乙' },
];

function step(running: boolean, settled = false, onResume: () => void = () => undefined) {
  return (
    <ConfirmStep
      nodeId="confirm"
      mode="choice"
      choices={CHOICES}
      savedText={'甲\n\n详甲'}
      busy={false}
      running={running}
      settled={settled}
      onResume={onResume}
    />
  );
}

describe('ConfirmStep', () => {
  it('运行中选项不能再切换', () => {
    renderWithProviders(step(true));
    expect(screen.getByRole('button', { name: /甲/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /乙/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /甲/ }).className).toContain(styles.choiceOn);
  });

  it('未运行时可以改选并直接运行', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    renderWithProviders(step(false, false, onResume));
    await user.click(screen.getByRole('button', { name: /乙/ }));
    expect(screen.getByRole('button', { name: /乙/ }).className).toContain(styles.choiceOn);
    expect(screen.queryByRole('button', { name: /重\s*置/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /运\s*行/ }));
    expect(screen.queryByText(CONFIRM_RERUN_TITLE)).toBeNull();
    expect(onResume).toHaveBeenCalledWith({ nodeId: 'confirm', text: '乙\n\n详乙', optionId: 'b' });
  });

  it('已经跑过先锁住，重置后运行要先确认', async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    renderWithProviders(step(false, true, onResume));
    expect(screen.getByRole('button', { name: /甲/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /运\s*行/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /重\s*置/ }));
    await user.click(screen.getByRole('button', { name: /乙/ }));
    await user.click(screen.getByRole('button', { name: /运\s*行/ }));
    const popup = await screen.findByRole('tooltip');
    expect(within(popup).getByText(CONFIRM_RERUN_TITLE)).toBeTruthy();
    expect(onResume).not.toHaveBeenCalled();
    await user.click(within(popup).getByRole('button', { name: /运\s*行/ }));
    expect(onResume).toHaveBeenCalledWith({ nodeId: 'confirm', text: '乙\n\n详乙', optionId: 'b' });
  });
});
