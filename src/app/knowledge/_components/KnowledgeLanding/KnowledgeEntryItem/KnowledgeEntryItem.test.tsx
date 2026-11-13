import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../../test/helpers/render';
import type { KnowledgeEntrySummary } from '@/app/api/knowledge/_shared/types';
import KnowledgeEntryItem from './KnowledgeEntryItem';

const entry: KnowledgeEntrySummary = {
  id: 'e1',
  title: '风扇选购',
  question: '怎么选',
  excerpt: '看风量',
  chatId: 'c1',
  messageId: 'm1',
  imageCount: 1,
  documentCount: 0,
  createdAt: '2026-11-01T08:00:00.000Z',
  updatedAt: '2026-11-02T08:00:00.000Z',
};

describe('KnowledgeEntryItem', () => {
  it('检索命中显示片段和来源，点编辑不打开详情', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onEdit = vi.fn();
    renderWithProviders(
      <KnowledgeEntryItem
        entry={entry}
        snippet="命中风量"
        sourceKind="content"
        onOpen={onOpen}
        onEdit={onEdit}
        onDelete={vi.fn()}
      />,
    );
    expect(screen.getByText('命中风量')).toBeInTheDocument();
    expect(screen.getByText('命中正文')).toBeInTheDocument();
    expect(screen.queryByText('看风量')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /编\s*辑/ }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('确认删除后调用 onDelete', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <KnowledgeEntryItem entry={entry} onOpen={vi.fn()} onEdit={vi.fn()} onDelete={onDelete} />,
    );
    expect(screen.getByText('看风量')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /删\s*除/ }));
    expect(await screen.findByText('删除知识库条目')).toBeInTheDocument();
    const buttons = document.querySelectorAll('.ant-popconfirm button');
    expect(buttons.length).toBeGreaterThan(0);
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    expect(onDelete).toHaveBeenCalledOnce();
  });
});
