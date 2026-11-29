'use client';

import { createContext, useContext } from 'react';

const AppSettingsContext = createContext<(() => void) | null>(null);

export const AppSettingsContextProvider = AppSettingsContext.Provider;

/** 打开应用配置弹窗。必须在 ProviderSettings 内调用。 */
export function useOpenAppSettings(): () => void {
  const open = useContext(AppSettingsContext);
  if (!open) {
    throw new Error('useOpenAppSettings 必须在 ProviderSettings 内使用');
  }
  return open;
}
