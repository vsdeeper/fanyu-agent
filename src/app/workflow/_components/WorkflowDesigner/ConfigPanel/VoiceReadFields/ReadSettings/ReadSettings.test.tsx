import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../../../../test/helpers/render';
import ReadSettings from './ReadSettings';
import type { ReadSettingsValues } from './utils';

const INITIAL: ReadSettingsValues = {
  rate: 1,
  pitch: 0,
  volume: 50,
  style: 'default',
  bassBoost: true,
  format: 'wav',
  sampleRate: 44100,
};

function settings(value: ReadSettingsValues, onChange: (next: ReadSettingsValues) => void) {
  return <ReadSettings value={value} onChange={onChange} voiceId={null} providerConfigs={[]} />;
}

describe('ReadSettings', () => {
  it('修改立刻写回，不再用确定和取消提交', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(settings(INITIAL, onChange));
    await user.click(screen.getByRole('button', { name: '设置' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /取\s*消/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /确\s*定/ })).toBeNull();
    expect(screen.queryByText('朗读正文')).toBeNull();
    const audition = screen.getByRole('button', { name: /试\s*听/ });
    expect(audition).toBeDisabled();
    expect(audition.className).toContain('ant-btn-primary');

    await user.click(screen.getByText('温柔'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ style: 'gentle', volume: 50 }));

    await user.click(screen.getByText('MP3'));
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ format: 'mp3', bassBoost: false, style: 'gentle' }),
    );
  });

  it('弹窗开着时父级重渲染，已改的风格还留在弹窗里', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = renderWithProviders(settings(INITIAL, onChange));
    await user.click(screen.getByRole('button', { name: '设置' }));
    await user.click(screen.getByText('温柔'));
    onChange.mockClear();
    rerender(settings({ ...INITIAL }, onChange));
    expect(screen.getByRole('radio', { name: '温柔' })).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });
});
