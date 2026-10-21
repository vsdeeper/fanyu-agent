import { describe, expect, it } from 'vitest';
import {
  imageTextModelIds,
  MODEL_CAPABILITIES,
  patchModel,
  resolveQualityForModel,
  toModelOptions,
} from './model-options';

describe('patchModel', () => {
  it('新模型仍支持当前清晰度时保留', () => {
    const next = patchModel(
      { model: 'gpt-image-2.5-flare-vip', clarity: '1K', quality: 'high' },
      'gemini-3.1-flash-image',
    );
    expect(next.model).toBe('gemini-3.1-flash-image');
    expect(next.clarity).toBe('1K');
  });

  it('新模型不支持当前清晰度时回该模型默认档', () => {
    const next = patchModel(
      { model: 'gpt-image-2.5-flare-vip', clarity: '1K', quality: 'high' },
      'doubao-seedream-4-5-251128',
    );
    expect(next.clarity).toBe('2K');
  });

  it('新模型仍支持当前质量时保留', () => {
    const next = patchModel(
      { model: 'gpt-image-2.5-flare-vip', clarity: '2K', quality: 'max' },
      'gpt-image-2.5-sunburst-vip',
    );
    expect(next.quality).toBe('max');
  });

  it('新模型不支持当前质量时回该模型默认档', () => {
    const next = patchModel(
      { model: 'gpt-image-2.5-flare-vip', clarity: '2K', quality: 'unknown' },
      'gpt-image-2.5-sunburst-vip',
    );
    expect(next.quality).toBe('xhigh');
  });

  it('未知质量切到官转回落 high，切到官逆回落 xhigh', () => {
    expect(
      patchModel(
        { model: 'gpt-image-2.5-flare-vip', clarity: '2K', quality: 'unknown' },
        'gpt-image-2.5-flare',
      ).quality,
    ).toBe('high');
    expect(
      patchModel(
        { model: 'gpt-image-2.5-flare', clarity: '2K', quality: 'unknown' },
        'gpt-image-2.5-flare-vip',
      ).quality,
    ).toBe('xhigh');
  });
});

describe('resolveQualityForModel', () => {
  it('官逆默认回落 xhigh', () => {
    expect(resolveQualityForModel('gpt-image-2.5-flare-vip', '')).toBe('xhigh');
  });

  it('官转默认回落 high', () => {
    expect(resolveQualityForModel('gpt-image-2.5-flare', '')).toBe('high');
  });
});

describe('MODEL_CAPABILITIES', () => {
  it('包含官转 Flare，不再包含已下线的 gpt-image-2-vip', () => {
    expect(MODEL_CAPABILITIES.some((item) => item.id === 'gpt-image-2.5-flare')).toBe(true);
    expect(MODEL_CAPABILITIES.some((item) => item.id === 'gpt-image-2-vip')).toBe(false);
  });

  it('网页版只出现在图文范围，不进工作室共用下拉', () => {
    expect(toModelOptions().some((item) => item.value === 'gpt-image-2.5-web')).toBe(false);
    expect(
      toModelOptions(imageTextModelIds()).some((item) => item.value === 'gpt-image-2.5-web'),
    ).toBe(true);
  });
});
