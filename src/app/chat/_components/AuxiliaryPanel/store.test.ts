import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('client-only', () => ({}));

import { useAuxiliaryPanelStore } from './store';

const file = {
  type: 'file-preview' as const,
  fileName: 'DESIGN.md',
  mediaType: 'text/markdown',
  source: { kind: 'http' as const, href: '/api/docs/a' },
};

beforeEach(() => {
  useAuxiliaryPanelStore.setState({ open: false, content: null, previewNonce: 0 });
});

describe('useAuxiliaryPanelStore', () => {
  it('打开时写入内容并递增预览序号，关闭仍保留内容', () => {
    useAuxiliaryPanelStore.getState().openPanel(file);
    useAuxiliaryPanelStore.getState().openPanel({ ...file, fileName: '第二次.md' });
    expect(useAuxiliaryPanelStore.getState()).toMatchObject({
      open: true,
      previewNonce: 2,
      content: { fileName: '第二次.md' },
    });

    useAuxiliaryPanelStore.getState().closePanel();
    expect(useAuxiliaryPanelStore.getState().open).toBe(false);
    expect(useAuxiliaryPanelStore.getState().content?.type).toBe('file-preview');

    useAuxiliaryPanelStore.getState().clearContent();
    expect(useAuxiliaryPanelStore.getState().content).toBeNull();
    expect(useAuxiliaryPanelStore.getState().previewNonce).toBe(2);
  });
});
