import { describe, expect, it } from 'vitest';

import {
  parseChatSettingsPayload,
  type ChatSettingsPayload,
  type ProviderCredential,
} from '@/app/api/chat/_shared/chat-settings';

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

function roundTrip<S extends 'providers' | 'chat' | 'generate' | 'edit'>(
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
  it('供应商配置复制不带 API Key，贴回时沿用目标页已有的密钥', () => {
    const serialized = serializeSettingsSection('providers', [
      { provider: 'deepseek', apiKey: '  sk-from-source  ', baseUrl: ' https://api.deepseek.com ' },
      { provider: 'laozhang', apiKey: 'sk-lz', baseUrl: 'https://api.laozhang.ai/v1' },
    ]);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(serialized.text).not.toContain('apiKey');
    expect(serialized.text).not.toContain('sk-from-source');
    expect(serialized.text).not.toContain('sk-lz');

    const parsed = parseSettingsSectionPayload(serialized.text, 'providers', [
      { provider: 'deepseek', apiKey: 'sk-local', baseUrl: 'https://old.example' },
    ]);
    expect(parsed).toEqual({
      ok: true,
      section: 'providers',
      value: [
        { provider: 'deepseek', apiKey: 'sk-local', baseUrl: 'https://api.deepseek.com' },
        { provider: 'laozhang', apiKey: '', baseUrl: 'https://api.laozhang.ai/v1' },
      ],
    });
  });

  it('剪贴板里自带的 API Key 不会被粘贴进来', () => {
    const text = JSON.stringify({
      kind: 'fanyu-chat-settings',
      section: 'providers',
      data: [{ provider: 'deepseek', apiKey: 'sk-leaked', baseUrl: 'https://api.deepseek.com' }],
    });
    expect(parseSettingsSectionPayload(text, 'providers', [])).toEqual({
      ok: true,
      section: 'providers',
      value: [{ provider: 'deepseek', apiKey: '', baseUrl: 'https://api.deepseek.com' }],
    });
  });

  it('空的供应商列表不能复制', () => {
    expect(serializeSettingsSection('providers', [])).toEqual({
      ok: false,
      message: '还没有供应商配置，没有可复制的内容',
    });
  });

  it('密钥为空时仍可复制，Base URL 为空则不行', () => {
    const serialized = serializeSettingsSection('providers', [
      { provider: 'deepseek', apiKey: '  ', baseUrl: 'https://api.deepseek.com' },
    ]);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    expect(serialized.text).not.toContain('apiKey');
    expect(
      serializeSettingsSection('providers', [
        { provider: 'deepseek', apiKey: 'sk-ds', baseUrl: '  ' },
      ]),
    ).toEqual({ ok: false, message: 'DeepSeek 的 Base URL 不能为空' });
  });

  it('重复供应商不能粘贴', () => {
    const serialized = serializeSettingsSection('providers', [PROVIDERS[0]]);
    expect(serialized.ok).toBe(true);
    if (!serialized.ok) return;
    const duplicated = serialized.text.replace(
      '"data": [',
      `"data": [\n    ${JSON.stringify(PROVIDERS[0])},`,
    );
    expect(parseSettingsSectionPayload(duplicated, 'providers', [])).toEqual({
      ok: false,
      message: '供应商不能重复',
    });
  });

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
      message: '对话供应商未在上方配置',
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
    expect(parseSettingsSectionPayload('这不是 JSON', 'providers', [])).toEqual({
      ok: false,
      message: '剪贴板内容不是有效的 JSON，请确认复制的是本页配置',
    });
    expect(parseSettingsSectionPayload('[]', 'providers', [])).toEqual({
      ok: false,
      message: '格式不对，请使用本页「复制」得到的配置',
    });
    expect(parseSettingsSectionPayload('   ', 'chat', PROVIDERS)).toEqual({
      ok: false,
      message: '剪贴板是空的',
    });
  });

  it('复制结果能通过整份对话设置的保存校验', () => {
    const providers = roundTrip('providers', PROVIDERS);
    const chat = roundTrip('chat', CHAT);
    const generate = roundTrip('generate', GENERATE);
    const edit = roundTrip('edit', {
      provider: 'laozhang',
      modelId: 'gemini-3.1-flash-image',
      size: '2K',
      quality: 'max',
    });
    expect(providers.ok && chat.ok && generate.ok && edit.ok).toBe(true);
    if (!providers.ok || !chat.ok || !generate.ok || !edit.ok) return;

    const payload: ChatSettingsPayload = {
      providerConfigs: providers.value,
      chatProvider: chat.value.chatProvider,
      chatModels: chat.value.chatModels,
      reasoningEffort: chat.value.reasoningEffort,
      generateImage: generate.value,
      editImage: edit.value,
    };
    const saved = parseChatSettingsPayload(payload);
    expect(saved).toEqual({ ok: true, settings: payload });
  });
});
