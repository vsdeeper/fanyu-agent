import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { WorkflowChoice } from '@/app/api/workflow/_shared/choices';
import { renderWithProviders } from '../../../../../../../test/helpers/render';
import styles from '../RunPanel.module.css';
import ConfirmCard from './ConfirmCard';

const CHOICES: WorkflowChoice[] = [
  { id: 'a', title: '甲', summary: '摘要甲', detail: '详甲' },
  { id: 'b', title: '乙', summary: '摘要乙', detail: '详乙' },
];

function card(running: boolean) {
  return (
    <ConfirmCard
      nodeId="confirm"
      title="选题调研确认卡"
      mode="choice"
      choices={CHOICES}
      savedText={'甲\n\n详甲'}
      open
      busy={false}
      running={running}
      onToggle={() => undefined}
      onResume={() => undefined}
    />
  );
}

describe('ConfirmCard', () => {
  it('继续运行时选项不能再切换', () => {
    renderWithProviders(card(true));
    expect(screen.getByRole('button', { name: /甲/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /乙/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /甲/ }).className).toContain(styles.choiceOn);
  });

  it('未运行时可以改选', async () => {
    const user = userEvent.setup();
    renderWithProviders(card(false));
    await user.click(screen.getByRole('button', { name: /乙/ }));
    expect(screen.getByRole('button', { name: /乙/ }).className).toContain(styles.choiceOn);
    expect(screen.getByRole('button', { name: /甲/ }).className).not.toContain(styles.choiceOn);
  });
});
