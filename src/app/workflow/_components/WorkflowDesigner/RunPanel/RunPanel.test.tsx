import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../../../test/helpers/render';
import RunPanel from './RunPanel';

function panel(running: boolean, onResume: () => Promise<void> = async () => undefined) {
  return (
    <RunPanel
      variables={[{ key: 'idea', name: '想法', required: true }]}
      inputs={{ idea: '公众号' }}
      onInput={() => undefined}
      running={running}
      entries={[{ nodeId: 'confirm', status: 'done', text: '已确认的正文' }]}
      titles={{ confirm: '确认' }}
      kinds={{ confirm: 'confirm' }}
      wordCountFlags={{}}
      endOutputSources={{}}
      confirmNodes={[{ id: 'confirm', mode: 'text' }]}
      edges={[]}
      error={null}
      paused={null}
      onRun={() => undefined}
      onStop={() => undefined}
      onResume={onResume}
    />
  );
}

describe('RunPanel 重新运行', () => {
  it('从头运行时按钮显示 loading', () => {
    renderWithProviders(panel(true));
    const button = screen.getByRole('button', { name: /重新运行/ });
    expect(button).toBeDisabled();
    expect(button.className).toContain('ant-btn-loading');
  });

  it('确认节点运行时只禁用，不显示 loading', async () => {
    const user = userEvent.setup();
    renderWithProviders(panel(false, () => new Promise(() => undefined)));
    await user.click(screen.getByRole('button', { name: '确认展开' }));
    await user.click(screen.getByRole('button', { name: '重 置' }));
    await user.click(screen.getByRole('button', { name: '运 行' }));
    const popup = await screen.findByRole('tooltip');
    await user.click(within(popup).getByRole('button', { name: '运 行' }));
    const button = screen.getByRole('button', { name: '重新运行' });
    expect(button).toBeDisabled();
    expect(button.className).not.toContain('ant-btn-loading');
  });
});
