import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../../test/helpers/render';
import type { KnowledgeEntry } from '@/app/api/knowledge/_shared/types';
import KnowledgeEntryDrawer from './KnowledgeEntryDrawer';

vi.mock('client-only', () => ({}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiDelete: vi.fn(),
}));
const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

vi.mock('@/lib/client/api-client', () => ({
  apiGet: (...args: unknown[]) => api.apiGet(...args),
  apiDelete: (...args: unknown[]) => api.apiDelete(...args),
}));

vi.mock('@ant-design/x-markdown', () => ({
  XMarkdown: ({ content }: { content: string }) => <div>{content}</div>,
}));

const entry: KnowledgeEntry = {
  id: 'e1',
  title: '风扇选购',
  question: '怎么选风扇',
  excerpt: '看风量',
  content: '正文里的风量',
  chatId: 'c1',
  messageId: 'm1',
  imageCount: 0,
  documentCount: 0,
  sources: [],
  assets: [],
  chatExists: false,
  createdAt: '2026-11-01T08:00:00.000Z',
  updatedAt: '2026-11-01T08:00:00.000Z',
};

beforeEach(() => {
  api.apiGet.mockReset();
  api.apiDelete.mockReset();
  push.mockReset();
});

describe('KnowledgeEntryDrawer', () => {
  it('原对话已删除时按钮不可用，编辑会回调', async () => {
    api.apiGet.mockResolvedValue(entry);
    const user = userEvent.setup();
    const onEdit = vi.fn();
    renderWithProviders(
      <KnowledgeEntryDrawer
        entryId="e1"
        version={0}
        onClose={vi.fn()}
        onEdit={onEdit}
        onChanged={vi.fn()}
      />,
    );

    expect(await screen.findByText('风扇选购')).toBeInTheDocument();
    expect(screen.getByText('正文里的风量')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '查看原对话' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /编\s*辑/ }));
    expect(onEdit).toHaveBeenCalledWith('e1');
    expect(push).not.toHaveBeenCalled();
  });

  it('确认删除后关闭并通知列表', async () => {
    api.apiGet.mockResolvedValue({ ...entry, chatExists: true });
    api.apiDelete.mockResolvedValue(null);
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onChanged = vi.fn();
    renderWithProviders(
      <KnowledgeEntryDrawer
        entryId="e1"
        version={0}
        onClose={onClose}
        onEdit={vi.fn()}
        onChanged={onChanged}
      />,
    );
    await screen.findByText('风扇选购');
    expect(screen.getByRole('button', { name: '查看原对话' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: /删\s*除/ }));
    expect(await screen.findByText('删除知识库条目')).toBeInTheDocument();
    const buttons = document.querySelectorAll('.ant-popconfirm button');
    expect(buttons.length).toBeGreaterThan(0);
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onChanged).toHaveBeenCalled();
    expect(api.apiDelete).toHaveBeenCalledWith('/api/knowledge/e1');
  });
});
