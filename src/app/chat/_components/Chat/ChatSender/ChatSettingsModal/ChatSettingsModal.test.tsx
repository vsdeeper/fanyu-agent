import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../../../test/helpers/render';
import { useChatSettingsStore } from '@/stores/chat-settings';
import ChatSettingsModal from './ChatSettingsModal';

vi.mock('client-only', () => ({}));

beforeEach(() => {
  localStorage.clear();
  useChatSettingsStore.setState({
    providerConfigs: [{ provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' }],
    amapWebKey: '',
    chatSettings: null,
    hydrated: true,
  });
});

describe('ChatSettingsModal', () => {
  it('打开后能看到对话设置表单', () => {
    renderWithProviders(
      <ChatSettingsModal open settings={null} onOpenChange={vi.fn()} onSave={vi.fn()} />,
    );
    expect(screen.getByText('对话设置')).toBeInTheDocument();
    expect(screen.getByLabelText('对话供应商')).toBeInTheDocument();
    expect(screen.getByLabelText('Pro 模型')).toBeInTheDocument();
    expect(screen.getByLabelText('Lite 模型')).toBeInTheDocument();
    expect(screen.getByLabelText('Mini 模型')).toBeInTheDocument();
  });
});
