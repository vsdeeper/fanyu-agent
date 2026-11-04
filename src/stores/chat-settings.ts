import 'client-only';

import { create } from 'zustand';
import {
  filterProvidersByCapability,
  IMAGE_MODELS_BY_PROVIDER,
  parseChatSettingsPayload,
  parseProviderConfigs,
  type ChatProviderId,
  type ChatSettingsPayload,
  type ImageSettingsProvider,
  type ProviderCredential,
  type ProviderKind,
} from '@/app/api/chat/_shared/chat-settings';

export const CHAT_SETTINGS_STORAGE_KEY = 'fanyu-chat-settings';

export type ProviderConfigsWriteResult = { ok: true } | { ok: false; message: string };

export type ChatSettingsStore = {
  /** 全局供应商凭据。整份对话设置尚未配齐时也可以单独存在。 */
  providerConfigs: ProviderCredential[];
  /** 高德 Web 服务 Key。存在同一份 localStorage，逆地理请求再带上。 */
  amapWebKey: string;
  settings: ChatSettingsPayload | null;
  hydrated: boolean;
  /** 客户端挂载后从 localStorage 恢复（只执行一次） */
  hydrate: () => void;
  setSettings: (settings: ChatSettingsPayload) => void;
  /**
   * 只更新供应商凭据，并尽量写回仍合法的整份对话设置。
   * 对话/生图/改图所选供应商已不在列表中时，改成剩余列表里的第一项。
   */
  setProviderConfigs: (providerConfigs: ProviderCredential[]) => ProviderConfigsWriteResult;
  setAmapWebKey: (amapWebKey: string) => void;
  setChatProvider: (chatProvider: ChatProviderId) => void;
};

function readRaw(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CHAT_SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function writeRaw(value: unknown) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify(value));
}

function readAmapWebKey(raw: Record<string, unknown> | null): string {
  const value = raw?.amapWebKey;
  return typeof value === 'string' ? value.trim() : '';
}

/** 写回对话设置时带上高德 Key。解析对话设置会丢掉这个字段，不能靠 settings 自己留住。 */
function writeStored(body: object, amapWebKey: string) {
  const next: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  delete next.amapWebKey;
  if (amapWebKey) next.amapWebKey = amapWebKey;
  writeRaw(next);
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

/** 对话设置：localStorage 持久化；chat / studio 跨路由共享 */
export const useChatSettingsStore = create<ChatSettingsStore>((set, get) => ({
  providerConfigs: [],
  amapWebKey: '',
  settings: null,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    const raw = readRaw();
    const amapWebKey = readAmapWebKey(raw);
    const parsed = raw ? parseChatSettingsPayload(raw) : { ok: false as const, message: '' };
    if (parsed.ok) {
      set({
        providerConfigs: parsed.settings.providerConfigs,
        amapWebKey,
        settings: parsed.settings,
        hydrated: true,
      });
      return;
    }
    set({
      providerConfigs: readProviderConfigs(raw),
      amapWebKey,
      settings: null,
      hydrated: true,
    });
  },
  setSettings: (settings) => {
    const parsed = parseChatSettingsPayload(settings);
    if (!parsed.ok) return;
    writeStored(parsed.settings, get().amapWebKey);
    set({
      providerConfigs: parsed.settings.providerConfigs,
      settings: parsed.settings,
      hydrated: true,
    });
  },
  setProviderConfigs: (providerConfigs) => {
    const parsed = parseProviderConfigs(providerConfigs);
    if (!parsed.ok) return parsed;
    const raw = readRaw() ?? {};
    const base = get().settings ?? raw;
    const reconciled = reconcileSelections(base as Record<string, unknown>, parsed.providerConfigs);
    const full = parseChatSettingsPayload(reconciled);
    const amapWebKey = get().amapWebKey;
    if (full.ok) {
      writeStored(full.settings, amapWebKey);
      set({
        providerConfigs: full.settings.providerConfigs,
        settings: full.settings,
        hydrated: true,
      });
      return { ok: true };
    }
    writeStored({ ...raw, providerConfigs: parsed.providerConfigs }, amapWebKey);
    set({ providerConfigs: parsed.providerConfigs, settings: null, hydrated: true });
    return { ok: true };
  },
  setAmapWebKey: (amapWebKey) => {
    const key = amapWebKey.trim();
    writeStored(readRaw() ?? {}, key);
    set({ amapWebKey: key });
  },
  setChatProvider: (chatProvider) => {
    const cur = get().settings;
    if (!cur) return;
    get().setSettings({ ...cur, chatProvider });
  },
}));
