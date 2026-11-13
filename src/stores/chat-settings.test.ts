/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('client-only', () => ({}));

const memory = new Map<string, string>();

vi.stubGlobal('window', {
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
    clear: () => {
      memory.clear();
    },
  },
});

import type { ChatSettings, ModelRuntimeSettings } from '@/lib/model/types';
import { DEFAULT_DEEPSEEK_REASONING_EFFORT } from '@/lib/model/constants';
import {
  defaultImageQualityForModel,
  parseModelRuntimeSettings,
  toChatSettings,
} from '@/lib/model/settings';
import {
  APP_SETTINGS_STORAGE_KEY,
  CHAT_SETTINGS_STORAGE_KEY,
  useChatSettingsStore,
} from './chat-settings';

const VALID: ModelRuntimeSettings = {
  providerConfigs: [
    { provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' },
    { provider: 'laozhang', apiKey: 'k', baseUrl: 'https://example.test' },
  ],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'm', modelLite: 'm', modelMini: 'm' },
  generateImage: {
    provider: 'laozhang',
    modelId: 'gpt-image-2.5-flare-vip',
    size: '2K',
    quality: 'xhigh',
  },
  editImage: {
    provider: 'laozhang',
    modelId: 'gpt-image-2.5-sunburst-vip',
    size: '2K',
    quality: 'xhigh',
  },
};

beforeEach(() => {
  memory.clear();
  useChatSettingsStore.setState({
    providerConfigs: [],
    amapWebKey: '',
    chatSettings: null,
    hydrated: false,
  });
});

describe('useChatSettingsStore', () => {
  it('hydrate 时丢弃非法 localStorage', () => {
    memory.set(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify({ chatProvider: 'x' }));
    useChatSettingsStore.getState().hydrate();
    expect(useChatSettingsStore.getState().chatSettings).toBeNull();
    expect(useChatSettingsStore.getState().providerConfigs).toEqual([]);
    expect(useChatSettingsStore.getState().hydrated).toBe(true);
  });

  it('整份设置不合法时仍恢复供应商凭据', () => {
    memory.set(
      CHAT_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        providerConfigs: [
          { provider: 'deepseek', apiKey: '  sk  ', baseUrl: ' https://api.deepseek.com ' },
        ],
        chatProvider: 'nope',
      }),
    );
    useChatSettingsStore.getState().hydrate();
    expect(useChatSettingsStore.getState().chatSettings).toBeNull();
    expect(useChatSettingsStore.getState().providerConfigs).toEqual([
      { provider: 'deepseek', apiKey: 'sk', baseUrl: 'https://api.deepseek.com' },
    ]);
    expect(JSON.parse(memory.get(APP_SETTINGS_STORAGE_KEY)!).providerConfigs).toEqual(
      useChatSettingsStore.getState().providerConfigs,
    );
    expect(JSON.parse(memory.get(CHAT_SETTINGS_STORAGE_KEY)!).providerConfigs).toBeUndefined();
  });

  it('hydrate 时恢复合法设置', () => {
    expect(parseModelRuntimeSettings(VALID).ok).toBe(true);
    memory.set(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify(VALID));
    useChatSettingsStore.getState().hydrate();
    expect(useChatSettingsStore.getState().chatSettings).toEqual(toChatSettings(VALID));
    expect(useChatSettingsStore.getState().providerConfigs).toEqual(VALID.providerConfigs);
  });

  it('保存供应商或整份设置时保留高德 Key', () => {
    memory.set(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify({ ...VALID, amapWebKey: 'amap-key' }));
    useChatSettingsStore.getState().hydrate();
    expect(useChatSettingsStore.getState().amapWebKey).toBe('amap-key');

    useChatSettingsStore.getState().setProviderConfigs(VALID.providerConfigs);
    expect(JSON.parse(memory.get(APP_SETTINGS_STORAGE_KEY)!).amapWebKey).toBe('amap-key');

    useChatSettingsStore.getState().setAmapWebKey('  next-key  ');
    useChatSettingsStore.getState().setChatSettings(toChatSettings(VALID));
    const appStored = JSON.parse(memory.get(APP_SETTINGS_STORAGE_KEY)!) as { amapWebKey?: string };
    const chatStored = JSON.parse(memory.get(CHAT_SETTINGS_STORAGE_KEY)!) as {
      amapWebKey?: string;
      providerConfigs?: unknown;
    };
    expect(appStored.amapWebKey).toBe('next-key');
    expect(chatStored.amapWebKey).toBeUndefined();
    expect(chatStored.providerConfigs).toBeUndefined();
    expect(useChatSettingsStore.getState().chatSettings?.chatProvider).toBe('deepseek');
  });

  it('没有完整对话设置时仍能单独保存供应商凭据', () => {
    const result = useChatSettingsStore
      .getState()
      .setProviderConfigs([
        { provider: 'laozhang', apiKey: ' sk ', baseUrl: ' https://api.laozhang.ai/v1 ' },
      ]);
    expect(result).toEqual({ ok: true });
    expect(useChatSettingsStore.getState().chatSettings).toBeNull();
    expect(useChatSettingsStore.getState().providerConfigs).toEqual([
      { provider: 'laozhang', apiKey: 'sk', baseUrl: 'https://api.laozhang.ai/v1' },
    ]);
    expect(JSON.parse(memory.get(APP_SETTINGS_STORAGE_KEY)!).providerConfigs).toEqual(
      useChatSettingsStore.getState().providerConfigs,
    );
    expect(memory.get(CHAT_SETTINGS_STORAGE_KEY)).toBeUndefined();
  });

  it('更换供应商列表后，失效的对话和生图供应商改到剩余第一项', () => {
    useChatSettingsStore.setState({ providerConfigs: VALID.providerConfigs });
    useChatSettingsStore.getState().setChatSettings(toChatSettings(VALID));
    const result = useChatSettingsStore.getState().setProviderConfigs([
      { provider: 'ark', apiKey: 'ark-key', baseUrl: 'https://ark.example' },
      { provider: 'zhipu', apiKey: 'zp-key', baseUrl: 'https://zhipu.example' },
    ]);
    expect(result).toEqual({ ok: true });
    const settings = useChatSettingsStore.getState().chatSettings;
    expect(settings?.chatProvider).toBe('ark');
    expect(settings?.chatModels).toEqual(VALID.chatModels);
    expect(settings?.generateImage.provider).toBe('ark');
    expect(settings?.generateImage.modelId).toBe('doubao-seedream-4-5-251128');
    expect(settings?.editImage.provider).toBe('ark');
    expect(settings?.editImage.modelId).toBe('doubao-seedream-4-5-251128');
  });

  it('供应商凭据不完整时不写入', () => {
    useChatSettingsStore.setState({ providerConfigs: VALID.providerConfigs });
    useChatSettingsStore.getState().setChatSettings(toChatSettings(VALID));
    const result = useChatSettingsStore
      .getState()
      .setProviderConfigs([
        { provider: 'deepseek', apiKey: ' ', baseUrl: 'https://api.deepseek.com' },
      ]);
    expect(result.ok).toBe(false);
    expect(useChatSettingsStore.getState().chatSettings).toEqual(toChatSettings(VALID));
    expect(useChatSettingsStore.getState().providerConfigs).toEqual(VALID.providerConfigs);
  });

  it('setChatSettings 拒绝非法载荷', () => {
    useChatSettingsStore.getState().setChatSettings({ chatProvider: 'deepseek' } as ChatSettings);
    expect(useChatSettingsStore.getState().chatSettings).toBeNull();
    expect(memory.get(CHAT_SETTINGS_STORAGE_KEY)).toBeUndefined();
  });

  it('setChatSettings 写入合法载荷', () => {
    useChatSettingsStore.setState({ providerConfigs: VALID.providerConfigs });
    useChatSettingsStore.getState().setChatSettings(toChatSettings(VALID));
    expect(useChatSettingsStore.getState().chatSettings).toEqual(toChatSettings(VALID));
    expect(JSON.parse(memory.get(CHAT_SETTINGS_STORAGE_KEY)!)).toEqual(toChatSettings(VALID));
    expect(memory.get(APP_SETTINGS_STORAGE_KEY)).toBeUndefined();
  });

  it('已有应用设置时，不用对话键里残留的凭据覆盖', () => {
    memory.set(
      APP_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        providerConfigs: [{ provider: 'ark', apiKey: 'ark-key', baseUrl: 'https://ark.example' }],
      }),
    );
    memory.set(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify({ ...VALID, amapWebKey: 'old-key' }));
    useChatSettingsStore.getState().hydrate();
    expect(useChatSettingsStore.getState().providerConfigs).toEqual([
      { provider: 'ark', apiKey: 'ark-key', baseUrl: 'https://ark.example' },
    ]);
    expect(useChatSettingsStore.getState().amapWebKey).toBe('');
    const chatStored = JSON.parse(memory.get(CHAT_SETTINGS_STORAGE_KEY)!) as {
      providerConfigs?: unknown;
      amapWebKey?: string;
    };
    expect(chatStored.providerConfigs).toBeUndefined();
    expect(chatStored.amapWebKey).toBeUndefined();
  });

  it('hydrate 时旧设置无 quality 回填为 xhigh', () => {
    const legacy = {
      ...VALID,
      generateImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-flare-vip' },
      editImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-sunburst-vip' },
    };
    memory.set(CHAT_SETTINGS_STORAGE_KEY, JSON.stringify(legacy));
    useChatSettingsStore.getState().hydrate();
    const settings = useChatSettingsStore.getState().chatSettings;
    expect(settings?.generateImage.quality).toBe('xhigh');
    expect(settings?.editImage.quality).toBe('xhigh');
  });

  it('不支持 quality 的模型解析时剥离 quality', () => {
    const raw = {
      ...VALID,
      generateImage: {
        provider: 'laozhang',
        modelId: 'gemini-3.1-flash-image',
        quality: 'max',
      },
      editImage: {
        provider: 'laozhang',
        modelId: 'gemini-3.1-flash-lite-image',
        quality: 'high',
      },
    };
    const parsed = parseModelRuntimeSettings(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.settings.generateImage.quality).toBeUndefined();
    expect(parsed.settings.editImage.quality).toBeUndefined();
  });

  it('DeepSeek 旧思考档位 minimal/medium/xhigh 回落 high，其余非法值拒绝', () => {
    for (const reasoningEffort of ['minimal', 'medium', 'xhigh']) {
      const parsed = parseModelRuntimeSettings({ ...VALID, reasoningEffort });
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      expect(parsed.settings.reasoningEffort).toBe(DEFAULT_DEEPSEEK_REASONING_EFFORT);
    }

    const kept = parseModelRuntimeSettings({ ...VALID, reasoningEffort: 'none' });
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    expect(kept.settings.reasoningEffort).toBe('none');

    const rejected = parseModelRuntimeSettings({ ...VALID, reasoningEffort: 'ultra' });
    expect(rejected.ok).toBe(false);
  });

  it('官转缺省 high，官逆缺省 xhigh；已下线 gpt-image-2-vip 按用途回落', () => {
    expect(defaultImageQualityForModel('gpt-image-2.5-flare')).toBe('high');
    expect(defaultImageQualityForModel('gpt-image-2.5-flare-vip')).toBe('xhigh');

    const retired = parseModelRuntimeSettings({
      ...VALID,
      generateImage: {
        provider: 'laozhang',
        modelId: 'gpt-image-2-vip',
        quality: 'xhigh',
      },
      editImage: {
        provider: 'laozhang',
        modelId: 'gpt-image-2-vip',
      },
    });
    expect(retired.ok).toBe(true);
    if (!retired.ok) return;
    expect(retired.settings.generateImage.modelId).toBe('gpt-image-2.5-flare-vip');
    expect(retired.settings.generateImage.quality).toBe('xhigh');
    expect(retired.settings.editImage.modelId).toBe('gpt-image-2.5-sunburst-vip');
    expect(retired.settings.editImage.quality).toBe('xhigh');

    const official = parseModelRuntimeSettings({
      ...VALID,
      providerConfigs: [
        ...VALID.providerConfigs,
        { provider: 'apiyi', apiKey: 'k', baseUrl: 'https://api.apiyi.com/v1' },
      ],
      generateImage: { provider: 'apiyi', modelId: 'gpt-image-2.5-flare' },
      editImage: {
        provider: 'apiyi',
        modelId: 'gpt-image-2.5-sunburst',
        quality: 'xhigh',
      },
    });
    expect(official.ok).toBe(true);
    if (!official.ok) return;
    expect(official.settings.generateImage.quality).toBe('high');
    expect(official.settings.editImage.quality).toBe('xhigh');
  });

  it('旧设置无 size 回填模型默认档', () => {
    const legacy = {
      ...VALID,
      generateImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-flare-vip', quality: 'xhigh' },
      editImage: { provider: 'laozhang', modelId: 'gpt-image-2.5-sunburst-vip', quality: 'xhigh' },
    };
    const parsed = parseModelRuntimeSettings(legacy);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.settings.generateImage.size).toBe('2K');
    expect(parsed.settings.editImage.size).toBe('2K');
  });

  it('未知尺寸拒绝；不在模型子集内的档位回落默认', () => {
    const rejected = parseModelRuntimeSettings({
      ...VALID,
      generateImage: { ...VALID.generateImage, size: '8K' },
    });
    expect(rejected.ok).toBe(false);

    const fallback = parseModelRuntimeSettings({
      ...VALID,
      providerConfigs: [
        ...VALID.providerConfigs,
        { provider: 'ark', apiKey: 'k', baseUrl: 'https://example.test' },
      ],
      generateImage: {
        provider: 'ark',
        modelId: 'doubao-seedream-4-5-251128',
        size: '1K',
      },
      editImage: {
        provider: 'laozhang',
        modelId: 'gemini-3.1-flash-lite-image',
        size: '4K',
      },
    });
    expect(fallback.ok).toBe(true);
    if (!fallback.ok) return;
    expect(fallback.settings.generateImage.size).toBe('2K');
    expect(fallback.settings.editImage.size).toBe('1K');
  });
});
