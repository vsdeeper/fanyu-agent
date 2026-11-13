import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { buildSkillCatalogPrompt } from './catalog-prompt';

describe('buildSkillCatalogPrompt', () => {
  it('区分可调用和知识库，且不含指令正文', () => {
    const prompt = buildSkillCatalogPrompt();
    expect(prompt).toContain('用户可调用');
    expect(prompt).toContain('brandkit（品牌规范板）');
    expect(prompt).toContain('主模型知识库');
    expect(prompt).toContain('design-md（设计系统文档）');
    expect(prompt).not.toContain('拟用生图提示词');
    expect(prompt).not.toContain('硬规则：一区块一图');
  });
});
