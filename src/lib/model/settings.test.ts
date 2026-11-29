import { describe, expect, it } from 'vitest';

import type { ProviderCredential } from '@/lib/model/types';

import { filterProvidersByCapability, findCredential, parseProviderConfigs } from './settings';

function credential(
  provider: ProviderCredential['provider'],
  apiKey: string,
  baseUrl: string,
): ProviderCredential {
  return { provider, apiKey, baseUrl };
}

describe('findCredential', () => {
  it('返回第一个匹配的供应商', () => {
    const first = credential('deepseek', 'a', 'https://a.example');
    const second = credential('deepseek', 'b', 'https://b.example');
    expect(
      findCredential([first, credential('ark', 'c', 'https://c.example'), second], 'deepseek'),
    ).toBe(first);
  });

  it('没有匹配时返回 undefined', () => {
    expect(findCredential([credential('ark', 'c', 'https://c.example')], 'zhipu')).toBeUndefined();
    expect(findCredential([], 'deepseek')).toBeUndefined();
  });
});

describe('filterProvidersByCapability', () => {
  it('只保留具备该能力的供应商，同名只留第一条', () => {
    const deepseek = credential('deepseek', 'a', 'https://a.example');
    const laozhang = credential('laozhang', 'b', 'https://b.example');
    const ark = credential('ark', 'c', 'https://c.example');
    const deepseekAgain = credential('deepseek', 'd', 'https://d.example');

    expect(filterProvidersByCapability([deepseek, laozhang, deepseekAgain, ark], 'chat')).toEqual([
      deepseek,
      ark,
    ]);
    expect(filterProvidersByCapability([deepseek, laozhang, ark], 'generate')).toEqual([
      laozhang,
      ark,
    ]);
  });

  it('百炼只有语音能力，不进入对话和生图', () => {
    const bailian = credential('bailian', 'k', 'https://ws.cn-beijing.maas.aliyuncs.com');
    const deepseek = credential('deepseek', 'a', 'https://a.example');
    expect(filterProvidersByCapability([bailian, deepseek], 'chat')).toEqual([deepseek]);
    expect(filterProvidersByCapability([bailian], 'generate')).toEqual([]);
    expect(filterProvidersByCapability([bailian], 'speech')).toEqual([bailian]);
  });

  it('空列表得到空列表', () => {
    expect(filterProvidersByCapability([], 'edit')).toEqual([]);
  });
});

describe('parseProviderConfigs', () => {
  it('空值与空数组得到空列表', () => {
    expect(parseProviderConfigs(null)).toEqual({ ok: true, providerConfigs: [] });
    expect(parseProviderConfigs(undefined)).toEqual({ ok: true, providerConfigs: [] });
    expect(parseProviderConfigs([])).toEqual({ ok: true, providerConfigs: [] });
  });

  it('非数组或条目不是对象时失败', () => {
    expect(parseProviderConfigs({ provider: 'deepseek' })).toEqual({
      ok: false,
      message: '供应商配置无效',
    });
    expect(parseProviderConfigs([null, 'deepseek'])).toEqual({
      ok: false,
      message: '供应商配置无效',
    });
  });

  it('未知供应商失败', () => {
    expect(
      parseProviderConfigs([{ provider: 'openai', apiKey: 'k', baseUrl: 'https://x.example' }]),
    ).toEqual({ ok: false, message: '未知供应商' });
  });

  it('接受百炼凭据', () => {
    expect(
      parseProviderConfigs([
        {
          provider: 'bailian',
          apiKey: ' sk-bailian ',
          baseUrl: ' https://ws.cn-beijing.maas.aliyuncs.com ',
        },
      ]),
    ).toEqual({
      ok: true,
      providerConfigs: [
        {
          provider: 'bailian',
          apiKey: 'sk-bailian',
          baseUrl: 'https://ws.cn-beijing.maas.aliyuncs.com',
        },
      ],
    });
  });

  it('密钥或 Base URL 为空时失败', () => {
    expect(
      parseProviderConfigs([
        { provider: 'deepseek', apiKey: '  ', baseUrl: 'https://api.deepseek.com' },
      ]),
    ).toEqual({ ok: false, message: 'DeepSeek 的密钥与 Base URL 不能为空' });
    expect(parseProviderConfigs([{ provider: 'zhipu', apiKey: 'zk', baseUrl: '' }])).toEqual({
      ok: false,
      message: '智谱 的密钥与 Base URL 不能为空',
    });
    expect(
      parseProviderConfigs([{ provider: 'apiyi', apiKey: null, baseUrl: 'https://apiyi.example' }]),
    ).toEqual({ ok: false, message: 'API易 的密钥与 Base URL 不能为空' });
  });

  it('同名供应商只保留第一条，并去掉首尾空白', () => {
    expect(
      parseProviderConfigs([
        { provider: 'ark', apiKey: '  key-1  ', baseUrl: ' https://ark.example.com/ ' },
        { provider: 'ark', apiKey: 'key-2', baseUrl: 'https://other.example.com' },
        { provider: 'laozhang', apiKey: 'lz', baseUrl: 'https://laozhang.example.com' },
      ]),
    ).toEqual({
      ok: true,
      providerConfigs: [
        { provider: 'ark', apiKey: 'key-1', baseUrl: 'https://ark.example.com/' },
        { provider: 'laozhang', apiKey: 'lz', baseUrl: 'https://laozhang.example.com' },
      ],
    });
  });
});
