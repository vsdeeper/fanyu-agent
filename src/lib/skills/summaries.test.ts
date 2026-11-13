import { describe, expect, it } from 'vitest';
import {
  designMdSummary,
  getSkillSummary,
  isSkillUserInvocable,
  listSkillSummaries,
} from './summaries';

describe('skill summaries', () => {
  it('菜单只列出可调用 skill，不含 design-md', () => {
    const ids = listSkillSummaries().map((skill) => skill.id);
    expect(ids).toContain('brandkit');
    expect(ids).not.toContain('design-md');
  });

  it('userInvocable 为 false 时不可调用', () => {
    expect(isSkillUserInvocable(designMdSummary)).toBe(false);
    expect(isSkillUserInvocable({ userInvocable: undefined })).toBe(true);
  });

  it('按 id 能查到不可调用摘要，未知 id 返回 undefined', () => {
    expect(getSkillSummary('design-md')?.name).toBe('设计系统文档');
    expect(getSkillSummary('missing')).toBeUndefined();
  });
});
