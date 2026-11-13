import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { App, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import ThemeProvider from '@/components/theme/ThemeProvider';

vi.mock('../constants', async () => {
  const actual = await vi.importActual<typeof import('../constants')>('../constants');
  return { ...actual, AUTOSAVE_INTERVAL_MS: 30 };
});

import { AUTOSAVE_OK } from '../constants';
import { useWorkflowAutosave } from './useWorkflowAutosave';

function wrapper({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

describe('useWorkflowAutosave', () => {
  it('未启用、没有基线或内容没变时不保存', async () => {
    const save = vi.fn().mockResolvedValue('next');
    const disabled = renderHook(
      () => useWorkflowAutosave({ enabled: false, snapshot: 'a', save }),
      { wrapper },
    );
    act(() => disabled.result.current.remember('base'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(save).not.toHaveBeenCalled();
    disabled.unmount();

    const { result, rerender } = renderHook(
      ({ snapshot }: { snapshot: string }) =>
        useWorkflowAutosave({ enabled: true, snapshot, save }),
      { wrapper, initialProps: { snapshot: 'same' } },
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(save).not.toHaveBeenCalled();

    act(() => result.current.remember('same'));
    rerender({ snapshot: 'same' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(save).not.toHaveBeenCalled();
  });

  it('内容变化后保存成功会提示，返回空则不提示', async () => {
    const save = vi.fn().mockResolvedValue(null);
    const skipped = renderHook(
      ({ snapshot }: { snapshot: string }) =>
        useWorkflowAutosave({ enabled: true, snapshot, save }),
      { wrapper, initialProps: { snapshot: 'base' } },
    );
    act(() => skipped.result.current.remember('base'));
    skipped.rerender({ snapshot: 'changed' });
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(screen.queryByText(AUTOSAVE_OK)).not.toBeInTheDocument();
    skipped.unmount();

    save.mockReset();
    save.mockResolvedValue('changed');
    const saved = renderHook(
      () => useWorkflowAutosave({ enabled: true, snapshot: 'changed', save }),
      { wrapper },
    );
    act(() => saved.result.current.remember('base'));
    expect(await screen.findByText(AUTOSAVE_OK)).toBeInTheDocument();
    const calls = save.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(save).toHaveBeenCalledTimes(calls);
  });
});
