import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/helpers/render';
import FileCard from './FileCard';

describe('FileCard', () => {
  it('加载中只显示骨架，就绪后可预览和下载', async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    const loading = renderWithProviders(<FileCard status="loading" fileName="DESIGN.md" />);
    expect(loading.container.querySelector('.ant-skeleton')).toBeTruthy();
    expect(screen.queryByText('DESIGN.md')).not.toBeInTheDocument();
    loading.unmount();

    renderWithProviders(
      <FileCard fileName="DESIGN.md" byteSize={1024} href="/api/docs/a" onPreview={onPreview} />,
    );
    await user.click(screen.getByRole('button'));
    expect(onPreview).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: '下载 DESIGN.md' })).toHaveAttribute(
      'href',
      '/api/docs/a',
    );
    expect(screen.getByText('MD 1.00KB')).toBeInTheDocument();
  });

  it('失败态不可预览，关掉下载后不渲染下载入口', () => {
    const failed = renderWithProviders(
      <FileCard status="failed" fileName="DESIGN.md" onPreview={vi.fn()} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('DESIGN.md')).toBeInTheDocument();
    failed.unmount();

    renderWithProviders(<FileCard fileName="说明.txt" showDownload={false} />);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
