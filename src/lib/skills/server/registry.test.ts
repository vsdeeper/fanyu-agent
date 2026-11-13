import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getSkill, listSkills } from './registry';

describe('skill registry', () => {
  it('列出全部 skill，含不可调用的知识库', () => {
    const ids = listSkills().map((skill) => skill.id);
    expect(ids).toEqual(['brandkit', 'mobile-design', 'web-design', 'design-md']);
    expect(listSkills().every((skill) => skill.instructions.length > 0)).toBe(true);
  });

  it('按 id 查找，未知返回 undefined', () => {
    expect(getSkill('web-design')?.name).toBe('Web 端设计');
    expect(getSkill('missing')).toBeUndefined();
  });
});
