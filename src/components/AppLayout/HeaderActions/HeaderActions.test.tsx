import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/helpers/render';
import { THEME_STORAGE_KEY } from '@/components/theme/constants';
import { getThemePreference, setThemeMode } from '@/components/theme/store';
import ProviderSettings from '../ProviderSettings';
import HeaderActions from './HeaderActions';

afterEach(() => {
  if (getThemePreference() !== 'light') setThemeMode('light');
  localStorage.removeItem(THEME_STORAGE_KEY);
  document.documentElement.removeAttribute('data-theme');
});

describe('HeaderActions', () => {
  it('水合后主题切换在前，应用配置在后', async () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    renderWithProviders(
      <ProviderSettings>
        <HeaderActions />
      </ProviderSettings>,
    );

    const mode = await screen.findByRole('button', { name: '切换到深色模式' });
    const settings = screen.getByRole('button', { name: '应用配置' });
    expect(mode.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
