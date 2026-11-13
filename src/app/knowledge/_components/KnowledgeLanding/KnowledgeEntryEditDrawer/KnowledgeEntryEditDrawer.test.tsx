import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../../test/helpers/render';
import type { KnowledgeEntry } from '@/app/api/knowledge/_shared/types';
import { CONTENT_TOOLTIP, DISCARD_TITLE, TITLE_TOOLTIP } from './constants';
import KnowledgeEntryEditDrawer from './KnowledgeEntryEditDrawer';

vi.mock('client-only', () => ({}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPatch: vi.fn(),
}));

vi.mock('@/lib/client/api-client', () => ({
  apiGet: (...args: unknown[]) => api.apiGet(...args),
  apiPatch: (...args: unknown[]) => api.apiPatch(...args),
}));

const entry: KnowledgeEntry = {
  id: 'e1',
  title: '风扇选购',
  question: '',
  excerpt: '看风量',
  content: '原来的正文',
  chatId: 'c1',
  messageId: 'm1',
  imageCount: 0,
  documentCount: 0,
  sources: [],
  assets: [],
  chatExists: true,
  createdAt: '2026-11-01T08:00:00.000Z',
  updatedAt: '2026-11-02T08:00:00.000Z',
};

beforeEach(() => {
  api.apiGet.mockReset();
  api.apiPatch.mockReset();
  api.apiGet.mockResolvedValue(entry);
});

describe('KnowledgeEntryEditDrawer', () => {
  it('说明在问号里，空标题不能保存', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <KnowledgeEntryEditDrawer entryId="e1" onClose={vi.fn()} onSaved={vi.fn()} />,
    );
    expect(await screen.findByDisplayValue('风扇选购')).toBeInTheDocument();
    expect(screen.queryByText(TITLE_TOOLTIP)).not.toBeInTheDocument();
    expect(screen.queryByText(CONTENT_TOOLTIP)).not.toBeInTheDocument();
    expect(document.querySelectorAll('.ant-form-item-tooltip').length).toBe(2);
    expect(document.querySelector('.ant-form-item-extra')).toBeNull();

    await user.hover(document.querySelectorAll('.ant-form-item-tooltip')[0]);
    expect(await screen.findByText(TITLE_TOOLTIP)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('标题'));
    await user.click(screen.getByRole('button', { name: /保\s*存/ }));
    expect(await screen.findByText('请填写标题')).toBeInTheDocument();
    expect(api.apiPatch).not.toHaveBeenCalled();
  });

  it('有未保存修改时关闭会先确认', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(
      <KnowledgeEntryEditDrawer entryId="e1" onClose={onClose} onSaved={vi.fn()} />,
    );
    const title = await screen.findByLabelText('标题');
    await user.type(title, '改');
    await user.click(screen.getByRole('button', { name: /取\s*消/ }));
    expect((await screen.findAllByText(DISCARD_TITLE)).length).toBeGreaterThan(0);
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /放\s*弃/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
