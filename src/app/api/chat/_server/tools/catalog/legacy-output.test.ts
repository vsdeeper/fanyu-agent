import { describe, expect, it } from 'vitest';

import { normalizeImageAssets } from './legacy-output';

describe('normalizeImageAssets', () => {
  it('优先使用 assets 数组', () => {
    expect(
      normalizeImageAssets({
        ok: true,
        assets: [{ assetId: 'a1' }, { assetId: 'a2' }],
        assetId: 'legacy',
      }),
    ).toEqual([{ assetId: 'a1' }, { assetId: 'a2' }]);
  });

  it('只有旧 assetId 时收成单元素数组', () => {
    expect(normalizeImageAssets({ ok: true, assetId: 'old-1' })).toEqual([{ assetId: 'old-1' }]);
  });

  it('空 assets 数组时回退到旧 assetId', () => {
    expect(normalizeImageAssets({ ok: true, assets: [], assetId: 'legacy' })).toEqual([
      { assetId: 'legacy' },
    ]);
  });

  it('都没有时返回空数组', () => {
    expect(normalizeImageAssets(undefined)).toEqual([]);
    expect(normalizeImageAssets({ ok: true })).toEqual([]);
    expect(normalizeImageAssets({ ok: true, assets: [] })).toEqual([]);
  });
});
