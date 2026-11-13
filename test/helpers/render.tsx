import { App, ConfigProvider } from 'antd';
import { render, type RenderOptions, type RenderResult } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import ThemeProvider from '@/components/theme/ThemeProvider';

/** 包上 antd App 与主题，组件里的 App.useApp() 才能用。 */
function Providers({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider>
      <App>
        <ThemeProvider>{children}</ThemeProvider>
      </App>
    </ConfigProvider>
  );
}

/**
 * 在应用常用 Provider 下渲染。
 * 需要自定义 wrapper 时请自行包一层，不要绕开 App。
 */
export function renderWithProviders(ui: ReactElement, options?: RenderOptions): RenderResult {
  return render(ui, { wrapper: Providers, ...options });
}
