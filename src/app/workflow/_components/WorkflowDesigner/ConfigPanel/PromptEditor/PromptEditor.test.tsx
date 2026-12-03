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

  it('朗读模式下插入变量时写入变量正文，不留占位', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(
      <PromptEditor
        options={[{ value: 'start.topic', label: '开始 / 主题' }]}
        insertVariable
        speechMarkup
        variableTexts={{ 'start.topic': '春日茶会' }}
        rows={2}
        value="你好"
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByTitle('开始 / 主题'));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });
    expect(onChange.mock.calls.at(-1)?.[0]).toBe('你好春日茶会');
  });

  it('朗读模式下没有正文时提示，不插入占位', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(
      <PromptEditor
        options={[{ value: 'start.topic', label: '开始 / 主题' }]}
        insertVariable
        speechMarkup
        variableTexts={{ 'start.topic': '' }}
        rows={2}
        value=""
        onChange={onChange}
      />,
    );

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByTitle('开始 / 主题'));

    expect(await screen.findByText('暂无该变量的正文，请先在运行里填写或跑通上游')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });
});
