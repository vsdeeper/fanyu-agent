import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/components/theme/ThemeProvider';
import { useExportResultImages } from './useExportResultImages';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

describe('useExportResultImages', () => {
  it('成功后结束导出中', async () => {
    const exportArchive = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() => useExportResultImages(exportArchive), { wrapper });
    await act(async () => {
      await result.current.handleExport();
    });
    expect(exportArchive).toHaveBeenCalledOnce();
    expect(result.current.exporting).toBe(false);
  });

  it('失败时提示并结束导出中', async () => {
    const exportArchive = vi.fn().mockRejectedValue(new Error('zip'));
    const { result } = renderHook(
      () => useExportResultImages(exportArchive, { logTag: 'studio', failedMessage: '导出失败' }),
      { wrapper },
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => {
      await result.current.handleExport();
    });
    expect(result.current.exporting).toBe(false);
    await waitFor(() => expect(screen.getByText('导出失败')).toBeInTheDocument());
  });
});
