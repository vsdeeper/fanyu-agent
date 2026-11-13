import { describe, expect, it } from 'vitest';

import type { ModelRuntimeSettings, ProviderCredential } from '@/lib/model/types';
import { parseModelRuntimeSettings } from '@/lib/model/settings';

import { parseSettingsSectionPayload, serializeSettingsSection } from './utils';

const PROVIDERS: ProviderCredential[] = [
  { provider: 'deepseek', apiKey: 'sk-ds', baseUrl: 'https://api.deepseek.com' },
  { provider: 'zhipu', apiKey: 'sk-zp', baseUrl: 'https://open.bigmodel.cn/api/paas/v4' },
  { provider: 'laozhang', apiKey: 'sk-lz', baseUrl: 'https://api.laozhang.ai/v1' },
  { provider: 'ark', apiKey: 'sk-ark', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3' },
];

const CHAT = {
  chatProvider: 'deepseek' as const,
  chatModels: { modelPro: 'pro', modelLite: 'lite', modelMini: 'mini' },
  reasoningEffort: 'max',
};

const GENERATE = {
  provider: 'laozhang' as const,
  modelId: 'gpt-image-2.5-flare-vip',
  size: '4K' as const,
  quality: 'max' as const,
};

function roundTrip<S extends 'chat' | 'generate' | 'edit'>(
  section: S,
  raw: unknown,
  configs: readonly ProviderCredential[] = PROVIDERS,
) {
  const serialized = serializeSettingsSection(section, raw);
  expect(serialized.ok).toBe(true);
  if (!serialized.ok) throw new Error('serialize failed');
  return parseSettingsSectionPayload(serialized.text, section, configs);
}

describe('serializeSettingsSection / parseSettingsSectionPayload', () => {
  it('对话配置带上思考强度，旧档位回落为高', () => {
    const parsed = roundTrip('chat', { ...CHAT, reasoningEffort: 'minimal' });
    expect(parsed).toMatchObject({
      ok: true,
      section: 'chat',
      value: { ...CHAT, reasoningEffort: 'high' },
    });
  });

  it('方舟对话丢掉思考强度', () => {
    const parsed = roundTrip('chat', {
      chatProvider: 'ark',
      chatModels: CHAT.chatModels,
      reasoningEffort: 'max',
    });
    expect(parsed).toEqual({
      ok: true,
      section: 'chat',
      value: { chatProvider: 'ark', chatModels: CHAT.chatModels },
    });
  });

  it('目标页没有该对话供应商时不能粘贴', () => {
    const serialized = serializeSettingsSection('chat', CHAT);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(parseSettingsSectionPayload(serialized.text, 'chat', [PROVIDERS[2]])).toEqual({
      ok: false,
      message: '对话供应商还未配置',
    });
  });

  it('智谱不接受关闭思考', () => {
    expect(
      serializeSettingsSection('chat', {
        chatProvider: 'zhipu',
        chatModels: CHAT.chatModels,
        reasoningEffort: 'none',
      }),
    ).toEqual({ ok: false, message: '智谱思考强度无效' });
  });

  it('生图可以贴到改图，不支持质量的模型不带质量', () => {
    const serialized = serializeSettingsSection('generate', {
      provider: 'ark',
      modelId: 'doubao-seedream-4-5-251128',
      size: '1K',
      quality: 'high',
    });
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(parseSettingsSectionPayload(serialized.text, 'edit', PROVIDERS)).toEqual({
      ok: true,
      section: 'edit',
      value: {
        provider: 'ark',
        modelId: 'doubao-seedream-4-5-251128',
        size: '2K',
      },
    });
  });

  it('生图配置不能贴进对话', () => {
    const serialized = serializeSettingsSection('generate', GENERATE);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(parseSettingsSectionPayload(serialized.text, 'chat', PROVIDERS)).toEqual({
      ok: false,
      message: '剪贴板里是「生图」，不能粘贴到「对话」',
    });
  });

  it('不是本页复制出来的 JSON 会被拒绝', () => {
    expect(parseSettingsSectionPayload('这不是 JSON', 'chat', PROVIDERS)).toEqual({
      ok: false,
      message: '剪贴板内容不是有效的 JSON，请确认复制的是本页配置',
    });
    expect(parseSettingsSectionPayload('[]', 'chat', PROVIDERS)).toEqual({
      ok: false,
      message: '格式不对，请使用本页「复制」得到的配置',
    });
    expect(parseSettingsSectionPayload('   ', 'chat', PROVIDERS)).toEqual({
      ok: false,
      message: '剪贴板是空的',
    });
  });

  it('复制结果能通过整份对话设置的保存校验', () => {
    const chat = roundTrip('chat', CHAT);
    const generate = roundTrip('generate', GENERATE);
    const edit = roundTrip('edit', {
      provider: 'laozhang',
      modelId: 'gemini-3.1-flash-image',
      size: '2K',
      quality: 'max',
    });
    expect(chat.ok && generate.ok && edit.ok).toBe(true);
    if (!chat.ok || !generate.ok || !edit.ok) return;

    const payload: ModelRuntimeSettings = {
      providerConfigs: PROVIDERS,
      chatProvider: chat.value.chatProvider,
      chatModels: chat.value.chatModels,
      reasoningEffort: chat.value.reasoningEffort,
      generateImage: generate.value,
      editImage: edit.value,
    };
    const saved = parseModelRuntimeSettings(payload);
    expect(saved).toEqual({ ok: true, settings: payload });
  });
});
