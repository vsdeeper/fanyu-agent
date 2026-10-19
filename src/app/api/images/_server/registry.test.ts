import { describe, expect, it } from 'vitest';
import { resolveExplicitImageModelId } from './registry';

describe('resolveExplicitImageModelId', () => {
  it('显式模型选择返回登记 id', () => {
    expect(resolveExplicitImageModelId('gpt-image-2.5-flare-vip')).toBe('gpt-image-2.5-flare-vip');
  });

  it('可解析官转，已下线的 gpt-image-2-vip 返回 null', () => {
    expect(resolveExplicitImageModelId('gpt-image-2.5-flare')).toBe('gpt-image-2.5-flare');
    expect(resolveExplicitImageModelId('gpt-image-2-vip')).toBeNull();
  });

  it('未知模型返回 null', () => {
    expect(resolveExplicitImageModelId('unknown-model')).toBeNull();
  });
});
