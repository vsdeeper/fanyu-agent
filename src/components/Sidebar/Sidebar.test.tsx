import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/helpers/render';
import { WorkspaceProvider } from '@/components/AppLayout/context';
import Sidebar from './Sidebar';

vi.mock('client-only', () => ({}));

vi.mock('@ant-design/x', () => ({
  Conversations: () => null,
}));

const push = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
const pathname = vi.hoisted(() => ({ value: '/knowledge' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh, replace: vi.fn() }),
  usePathname: () => pathname.value,
}));

vi.mock('@/lib/client/api-client', () => ({
  apiDelete: vi.fn(),
}));

const chats = [
  {
    id: 'c1',
    title: '风扇选型',
    createdAt: '2026-11-14T00:00:00.000Z',
    updatedAt: '2026-11-14T01:00:00.000Z',
  },
];

beforeEach(() => {
  push.mockReset();
  refresh.mockReset();
  pathname.value = '/knowledge';
});

describe('Sidebar', () => {
  it('当前在知识库时高亮，并可以从这里开启新对话', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <WorkspaceProvider>
        <Sidebar chats={chats} />
      </WorkspaceProvider>,
    );

    const knowledge = screen.getByRole('button', { name: /知识库/ });
    expect(knowledge).toHaveAttribute('aria-current', 'page');
    await user.click(knowledge);
    expect(push).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /开启新对话/ }));
    expect(push).toHaveBeenCalledWith('/chat');
    expect(refresh).toHaveBeenCalled();
  });

  it('从对话页进入工作室', async () => {
    pathname.value = '/chat';
    const user = userEvent.setup();
    renderWithProviders(
      <WorkspaceProvider>
        <Sidebar chats={[]} />
      </WorkspaceProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'appstore 工作室' }));
    expect(push).toHaveBeenCalledWith('/studio');
    expect(refresh).toHaveBeenCalled();
  });
});
