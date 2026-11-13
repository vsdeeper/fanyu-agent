import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/helpers/render';
import { THEME_STORAGE_KEY } from '@/components/theme/constants';
import { getThemePreference, setThemeMode } from '@/components/theme/store';
import ModeSwitch from './ModeSwitch';

afterEach(() => {
  if (getThemePreference() !== 'light') setThemeMode('light');
  localStorage.removeItem(THEME_STORAGE_KEY);
  document.documentElement.removeAttribute('data-theme');
});

describe('ModeSwitch', () => {
  it('水合后显示下一步，点击切到深色', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    const user = userEvent.setup();
    renderWithProviders(<ModeSwitch />);
    const button = await screen.findByRole('button', { name: '切换到深色模式' });
    await user.click(button);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '切换到跟随系统' })).toBeInTheDocument(),
    );
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });
});
