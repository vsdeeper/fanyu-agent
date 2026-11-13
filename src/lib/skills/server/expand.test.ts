import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getSkill } from './registry';
import { expandSkillTokensInText } from './expand';

describe('expandSkillTokensInText', () => {
  it('首次展开完整指令，已出现过的 id 只留短引用', () => {
    const skill = getSkill('brandkit');
    expect(skill).toBeDefined();
    const seen = new Set<string>();
    const first = expandSkillTokensInText('/brandkit', seen);
    expect(first).toContain('【Skill：品牌规范板】');
    expect(first).toContain(skill!.instructions);

    const second = expandSkillTokensInText('再来 /brandkit', seen);
    expect(second).toBe('再来 【Skill：品牌规范板】');
    expect(second).not.toContain(skill!.instructions);
  });

  it('不可调用和未知 id 保留原文', () => {
    expect(expandSkillTokensInText('/design-md 以及 /missing')).toBe('/design-md 以及 /missing');
  });

  it('紧贴中文的斜杠不把后文吞进 id', () => {
    const expanded = expandSkillTokensInText('/brandkit用暖色');
    expect(expanded.startsWith('【Skill：品牌规范板】')).toBe(true);
    expect(expanded.endsWith('用暖色')).toBe(true);
  });
});
