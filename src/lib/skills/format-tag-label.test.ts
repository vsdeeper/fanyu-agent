import { describe, expect, it } from 'vitest';
import { formatSkillTagLabel } from './format-tag-label';

describe('formatSkillTagLabel', () => {
  it('无图标时只保留斜杠和名称', () => {
    expect(formatSkillTagLabel({ name: '品牌规范板' })).toBe('/品牌规范板');
  });

  it('有图标时把图标放在斜杠名称前', () => {
    expect(formatSkillTagLabel({ name: '品牌规范板', icon: '✦' })).toBe('✦ /品牌规范板');
  });
});
