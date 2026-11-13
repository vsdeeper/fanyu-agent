import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_RESOLVED_COOKIE_KEY, THEME_STORAGE_KEY } from './constants';
import {
  getResolvedMode,
  getThemePreference,
  hydrateThemeMode,
  setThemeMode,
  subscribeThemeMode,
  toggleThemeMode,
} from './store';

const originalMatchMedia = window.matchMedia;

type MediaControl = {
  add: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  emit: (matches: boolean) => void;
};

function installMatchMedia(initial = false): MediaControl {
  let matches = initial;
  const listeners = new Set<() => void>();
  const add = vi.fn((type: string, listener: () => void) => {
    if (type === 'change') listeners.add(listener);
  });
  const remove = vi.fn((type: string, listener: () => void) => {
    if (type === 'change') listeners.delete(listener);
  });
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    get matches() {
      return matches;
    },
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: add,
    removeEventListener: remove,
    dispatchEvent: () => false,
  }));
  return {
    add,
    remove,
    emit(next: boolean) {
      matches = next;
      for (const listener of listeners) listener();
    },
  };
}

function clearThemeStorage(): void {
  localStorage.removeItem(THEME_STORAGE_KEY);
  document.cookie = `${THEME_RESOLVED_COOKIE_KEY}=; path=/; max-age=0`;
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.style.colorScheme = '';
}

beforeEach(() => {
  if (getThemePreference() !== 'light') setThemeMode('light');
  clearThemeStorage();
});

afterEach(() => {
  if (getThemePreference() !== 'light') setThemeMode('light');
  window.matchMedia = originalMatchMedia;
  clearThemeStorage();
});

describe('主题 store', () => {
  it('按 light → dark → system → light 循环，并写入偏好和解析后的 cookie', () => {
    installMatchMedia(false);
    localStorage.setItem(THEME_STORAGE_KEY, 'light');
    hydrateThemeMode();

    expect(getThemePreference()).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.cookie).toContain(`${THEME_RESOLVED_COOKIE_KEY}=light`);

    toggleThemeMode();
    expect(getThemePreference()).toBe('dark');
    expect(getResolvedMode()).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.cookie).toContain(`${THEME_RESOLVED_COOKIE_KEY}=dark`);

    toggleThemeMode();
    expect(getThemePreference()).toBe('system');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
    expect(getResolvedMode()).toBe('light');

    toggleThemeMode();
    expect(getThemePreference()).toBe('light');
  });

  it('system 模式监听 matchMedia 的 change，离开后不再跟着变', () => {
    const media = installMatchMedia(false);
    localStorage.setItem(THEME_STORAGE_KEY, 'system');
    hydrateThemeMode();
    expect(getResolvedMode()).toBe('light');
    expect(media.add).toHaveBeenCalled();

    media.emit(true);
    expect(getResolvedMode()).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.cookie).toContain(`${THEME_RESOLVED_COOKIE_KEY}=dark`);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');

    setThemeMode('light');
    expect(media.remove).toHaveBeenCalled();
    media.emit(false);
    expect(getResolvedMode()).toBe('light');
  });

  it('重复设置同一偏好不通知', () => {
    installMatchMedia(false);
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    hydrateThemeMode();
    const listener = vi.fn();
    const unsubscribe = subscribeThemeMode(listener);
    setThemeMode('dark');
    expect(listener).not.toHaveBeenCalled();
    setThemeMode('light');
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
  });
});
