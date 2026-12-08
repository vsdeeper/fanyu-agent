import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../test/helpers/render';
import ChatManageList from './ChatManageList';

vi.mock('client-only', () => ({}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/chat/manage',
}));

vi.mock('@/lib/client/api-client', () => ({
  apiGet: (...args: unknown[]) => api.apiGet(...args),
  apiPost: (...args: unknown[]) => api.apiPost(...args),
  apiDelete: (...args: unknown[]) => api.apiDelete(...args),
}));

// 顶栏含 AppSettingsButton，本用例只测列表批删，不挂 ProviderSettings。
vi.mock('@/components/AppLayout/HeaderActions', () => ({
  default: () => null,
}));

beforeEach(() => {
  api.apiGet.mockReset();
  api.apiPost.mockReset();
  api.apiDelete.mockReset();
  api.apiGet.mockResolvedValue({
    items: [
      {
        id: 'c1',
        title: '风扇选型',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-03T00:00:00.000Z',
      },
    ],
  });
});

describe('ChatManageList', () => {
  it('未选中时批量删除不可用，选中后确认删除', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ChatManageList />);
    expect(screen.getByText('对话管理')).toBeInTheDocument();
    const batch = screen.getByRole('button', { name: '批量删除' });
    expect(batch).toBeDisabled();

    expect(await screen.findByText('风扇选型')).toBeInTheDocument();
    const checkboxes = screen.getAllByRole('checkbox');
    await user.click(checkboxes[0]);
    expect(batch).toBeEnabled();
    await user.click(batch);
    expect((await screen.findAllByText(/确认批量删除/)).length).toBeGreaterThan(0);

    api.apiPost.mockResolvedValue({ deleted: 1 });
    const confirm = document.querySelector('.ant-modal-confirm .ant-btn-dangerous');
    expect(confirm).toBeTruthy();
    await user.click(confirm as HTMLElement);
    await waitFor(() =>
      expect(api.apiPost).toHaveBeenCalledWith('/api/chats/batch-delete', { ids: ['c1'] }),
    );
  });
});
