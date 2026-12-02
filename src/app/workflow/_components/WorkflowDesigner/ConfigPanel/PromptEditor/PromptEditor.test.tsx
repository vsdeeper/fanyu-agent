import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { speechPauseToken } from '@/app/api/voices/_shared/speech-markup';
import { renderWithProviders } from '../../../../../../../test/helpers/render';
import PromptEditor from './PromptEditor';

describe('PromptEditor speechMarkup', () => {
  it('默认不显示停顿入口', () => {
    renderWithProviders(
      <PromptEditor options={[]} insertVariable rows={2} value="" onChange={vi.fn()} />,
    );
    expect(screen.queryByRole('button', { name: /插入停顿/ })).toBeNull();
    expect(screen.getByText('插入变量')).toBeTruthy();
  });

  it('开启后显示插入停顿', () => {
    renderWithProviders(
      <PromptEditor
        options={[]}
        insertVariable
        speechMarkup
        rows={2}
        value="正文"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /插入停顿/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /语气词/ })).toBeNull();
  });

  it('在含变量展示名的正文末尾插入停顿并写回 id 占位', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(
      <PromptEditor
        options={[{ value: 'start.topic', label: '开始 / 主题' }]}
        insertVariable
        speechMarkup
        rows={2}
        value="前{{start.topic}}"
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: /插入停顿/ }));
    await user.click(await screen.findByRole('menuitem', { name: '500 毫秒' }));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });
    const last = onChange.mock.calls.at(-1)?.[0] as string;
    expect(last).toBe(`前{{start.topic}}${speechPauseToken(500)}`);
  });
});
