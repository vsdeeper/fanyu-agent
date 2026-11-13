import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

/** antd 与主题依赖 matchMedia；jsdom 默认没有。 */
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver = ResizeObserverStub;

const nativeGetComputedStyle = window.getComputedStyle.bind(window);

/** antd 读取计算样式时，jsdom 常缺 transform 等字段。 */
window.getComputedStyle = (element: Element, pseudoElt?: string | null) => {
  const style = nativeGetComputedStyle(element, pseudoElt);
  if (!style.transform) {
    Object.defineProperty(style, 'transform', { value: 'none', configurable: true });
  }
  return style;
};
