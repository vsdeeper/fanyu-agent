import 'client-only';

import { create } from 'zustand';
import type {
  ChatProviderId,
  ChatSettings,
  ImageSettingsProvider,
  ProviderCredential,
  ProviderKind,
} from '@/lib/model/types';
import { IMAGE_MODELS_BY_PROVIDER } from '@/lib/model/constants';
import {
  filterProvidersByCapability,
  parseModelRuntimeSettings,
  parseProviderConfigs,
  toChatSettings,
} from '@/lib/model/settings';

/** 对话设置。不含供应商凭据和高德 Key。 */
export const CHAT_SETTINGS_STORAGE_KEY = 'fanyu-chat-settings';

/** 应用设置：供应商凭据和高德 Key。 */
export const APP_SETTINGS_STORAGE_KEY = 'fanyu-app-settings';

export type ProviderConfigsWriteResult = { ok: true } | { ok: false; message: string };

export type ChatSettingsStore = {
  /** 应用设置：供应商凭据。对话设置还没配齐时也可以单独存在。 */
  providerConfigs: ProviderCredential[];
  /** 应用设置：高德 Web 服务 Key。与凭据存在 fanyu-app-settings，逆地理请求再带上。 */
  amapWebKey: string;
  /** 对话设置。不含凭据。 */
  chatSettings: ChatSettings | null;
  hydrated: boolean;
  /** 客户端挂载后从 localStorage 恢复（只执行一次） */
  hydrate: () => void;
  setChatSettings: (chatSettings: ChatSettings) => void;
  /**
   * 只更新应用设置里的供应商凭据，并尽量改写仍合法的对话设置。
   * 对话/生图/改图所选供应商已不在列表中时，改成剩余列表里的第一项。
   */
  setProviderConfigs: (providerConfigs: ProviderCredential[]) => ProviderConfigsWriteResult;
  setAmapWebKey: (amapWebKey: string) => void;
  setChatProvider: (chatProvider: ChatProviderId) => void;
};

function readRecord(key: string): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function writeRecord(key: string, value: unknown) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

function removeRecord(key: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(key);
}

function readAmapWebKey(raw: Record<string, unknown> | null): string {
  const value = raw?.amapWebKey;
  return typeof value === 'string' ? value.trim() : '';
}

function hasAppFields(raw: Record<string, unknown>): boolean {
  return 'providerConfigs' in raw || 'amapWebKey' in raw;
}

/** 旧版把应用设置写在对话键里。拆走后对话键只留模型选型。 */
function withoutAppFields(raw: Record<string, unknown>): Record<string, unknown> | null {
  const next = { ...raw };
  delete next.providerConfigs;
  delete next.amapWebKey;
  return Object.keys(next).length > 0 ? next : null;
}

function writeAppSettings(providerConfigs: ProviderCredential[], amapWebKey: string) {
  if (providerConfigs.length === 0 && !amapWebKey) {
    removeRecord(APP_SETTINGS_STORAGE_KEY);
    return;
  }
  const body: Record<string, unknown> = { providerConfigs };
  if (amapWebKey) body.amapWebKey = amapWebKey;
  writeRecord(APP_SETTINGS_STORAGE_KEY, body);
}

function writeChatSettings(chatSettings: ChatSettings) {
  writeRecord(CHAT_SETTINGS_STORAGE_KEY, chatSettings);
}

/**
 * 读应用设置。fanyu-app-settings 还没有时，从旧的合并对话键里拆出来并写回。
 * 已有应用键时不以对话键里残留的凭据覆盖。
 */
function loadAppSettings(chatRaw: Record<string, unknown> | null): {
  providerConfigs: ProviderCredential[];
  amapWebKey: string;
  chatRaw: Record<string, unknown> | null;
} {
  const appRaw = readRecord(APP_SETTINGS_STORAGE_KEY);
  const legacy = chatRaw && hasAppFields(chatRaw) ? chatRaw : null;
  const chatOnly = legacy ? withoutAppFields(legacy) : chatRaw;
  if (legacy) {
    if (chatOnly) writeRecord(CHAT_SETTINGS_STORAGE_KEY, chatOnly);
    else removeRecord(CHAT_SETTINGS_STORAGE_KEY);
  }
  if (appRaw) {
    return {
      providerConfigs: readProviderConfigs(appRaw),
      amapWebKey: readAmapWebKey(appRaw),
      chatRaw: chatOnly,
    };
  }
  const providerConfigs = legacy ? readProviderConfigs(legacy) : [];
  const amapWebKey = legacy ? readAmapWebKey(legacy) : '';
  if (legacy) writeAppSettings(providerConfigs, amapWebKey);
  return { providerConfigs, amapWebKey, chatRaw: chatOnly };
}

function readProviderConfigs(raw: Record<string, unknown> | null): ProviderCredential[] {
  const parsed = parseProviderConfigs(raw?.providerConfigs);
  return parsed.ok ? parsed.providerConfigs : [];
}

function isImageSettingsProvider(provider: ProviderKind): provider is ImageSettingsProvider {
  return provider in IMAGE_MODELS_BY_PROVIDER;
}

/**
 * 所选供应商已从凭据列表消失时，改到该能力剩余的第一项。
 * 生图/改图同时换成新供应商的默认模型，避免模型与供应商对不上导致整份设置被丢掉。
 */
function reconcileSelections(
  base: Record<string, unknown>,
  providerConfigs: ProviderCredential[],
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...base, providerConfigs };
  const chatOptions = filterProvidersByCapability(providerConfigs, 'chat');
  if (
    typeof next.chatProvider === 'string' &&
    !chatOptions.some((item) => item.provider === next.chatProvider)
  ) {
    if (chatOptions[0]) next.chatProvider = chatOptions[0].provider;
  }
  next.generateImage = retargetImage(next.generateImage, 'generate', providerConfigs);
  next.editImage = retargetImage(next.editImage, 'edit', providerConfigs);
  return next;
}

function retargetImage(
  raw: unknown,
  capability: 'generate' | 'edit',
  providerConfigs: ProviderCredential[],
): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const record = raw as Record<string, unknown>;
  const options = filterProvidersByCapability(providerConfigs, capability);
  if (
    typeof record.provider === 'string' &&
    options.some((item) => item.provider === record.provider)
  ) {
    return raw;
  }
  const next = options[0];
  if (!next || !isImageSettingsProvider(next.provider)) return raw;
  return {
    ...record,
    provider: next.provider,
    modelId: IMAGE_MODELS_BY_PROVIDER[next.provider][0]?.id,
  };
}

/** 应用设置与对话设置分键存放；chat / studio 跨路由共享。 */
export const useChatSettingsStore = create<ChatSettingsStore>((set, get) => ({
  providerConfigs: [],
  amapWebKey: '',
  chatSettings: null,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    const loaded = loadAppSettings(readRecord(CHAT_SETTINGS_STORAGE_KEY));
    const parsed = loaded.chatRaw
      ? parseModelRuntimeSettings({ ...loaded.chatRaw, providerConfigs: loaded.providerConfigs })
      : { ok: false as const, message: '' };
    if (parsed.ok) {
      const chatSettings = toChatSettings(parsed.settings);
      writeChatSettings(chatSettings);
      set({
        providerConfigs: loaded.providerConfigs,
        amapWebKey: loaded.amapWebKey,
        chatSettings,
        hydrated: true,
      });
      return;
    }
    set({
      providerConfigs: loaded.providerConfigs,
      amapWebKey: loaded.amapWebKey,
      chatSettings: null,
      hydrated: true,
    });
  },
  setChatSettings: (chatSettings) => {
    const parsed = parseModelRuntimeSettings({
      ...chatSettings,
      providerConfigs: get().providerConfigs,
    });
    if (!parsed.ok) return;
    const next = toChatSettings(parsed.settings);
    writeChatSettings(next);
    set({
      chatSettings: next,
      hydrated: true,
    });
  },
  setProviderConfigs: (providerConfigs) => {
    const parsed = parseProviderConfigs(providerConfigs);
    if (!parsed.ok) return parsed;
    const chatRaw = readRecord(CHAT_SETTINGS_STORAGE_KEY) ?? {};
    const current = get().chatSettings;
    const base = current ? { ...current } : chatRaw;
    const reconciled = reconcileSelections(base as Record<string, unknown>, parsed.providerConfigs);
    const full = parseModelRuntimeSettings(reconciled);
    const amapWebKey = get().amapWebKey;
    writeAppSettings(parsed.providerConfigs, amapWebKey);
    if (full.ok) {
      const chatSettings = toChatSettings(full.settings);
      writeChatSettings(chatSettings);
      set({
        providerConfigs: full.settings.providerConfigs,
        chatSettings,
        hydrated: true,
      });
      return { ok: true };
    }
    set({ providerConfigs: parsed.providerConfigs, chatSettings: null, hydrated: true });
    return { ok: true };
  },
  setAmapWebKey: (amapWebKey) => {
    const key = amapWebKey.trim();
    writeAppSettings(get().providerConfigs, key);
    set({ amapWebKey: key });
  },
  setChatProvider: (chatProvider) => {
    const cur = get().chatSettings;
    if (!cur) return;
    get().setChatSettings({ ...cur, chatProvider });
  },
}));
