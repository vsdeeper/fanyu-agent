import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { ModelRuntimeSettings } from '@/lib/model/types';

import {
  getModelSettings,
  resolveCredentialFromSettings,
  runWithModelSettings,
} from './request-settings';

const settings: ModelRuntimeSettings = {
  providerConfigs: [
    { provider: 'deepseek', apiKey: '  sk-test  ', baseUrl: ' https://api.deepseek.com ' },
    { provider: 'ark', apiKey: '   ', baseUrl: 'https://ark.example.com' },
  ],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'pro', modelLite: 'lite', modelMini: 'mini' },
  generateImage: { provider: 'laozhang', modelId: 'img', size: '2K' },
  editImage: { provider: 'laozhang', modelId: 'img', size: '2K' },
};

describe('runWithModelSettings', () => {
  it('作用域内能读到本轮设置，结束后外侧读不到', async () => {
    expect(getModelSettings()).toBeUndefined();

    const seen = runWithModelSettings(settings, () => getModelSettings());
    expect(seen).toBe(settings);

    const afterAwait = await runWithModelSettings(settings, async () => {
      await Promise.resolve();
      return getModelSettings();
    });
    expect(afterAwait).toBe(settings);
    expect(getModelSettings()).toBeUndefined();
  });

  it('作用域外解析凭据会抛错', () => {
    expect(() => resolveCredentialFromSettings('deepseek')).toThrow(/缺少模型运行配置/);
  });
});

describe('resolveCredentialFromSettings', () => {
  it('命中时去掉密钥和 Base URL 的首尾空白', () => {
    const credential = runWithModelSettings(settings, () =>
      resolveCredentialFromSettings('deepseek'),
    );
    expect(credential).toEqual({
      apiKey: 'sk-test',
      baseUrl: 'https://api.deepseek.com',
    });
  });

  it('找不到供应商或字段为空白时抛错', () => {
    expect(() =>
      runWithModelSettings(settings, () => resolveCredentialFromSettings('ark')),
    ).toThrow('供应商 ark 未配置密钥或 Base URL');
    expect(() =>
      runWithModelSettings(settings, () => resolveCredentialFromSettings('laozhang')),
    ).toThrow('供应商 laozhang 未配置密钥或 Base URL');
  });
});
