import { describe, expect, it, vi } from 'vitest';
import type { UIMessage } from 'ai';

vi.mock('server-only', () => ({}));

import { resolveTurnSkills } from './resolve-turn';

function user(text: string, skillIds?: string[]): UIMessage {
  return {
    id: 'u',
    role: 'user',
    parts: [{ type: 'text', text }],
    metadata: skillIds ? { skillIds } : undefined,
  };
}

describe('resolveTurnSkills', () => {
  it('没有用户消息时返回空结果', () => {
    const result = resolveTurnSkills([{ id: 'a', role: 'assistant', parts: [] }], { log: false });
    expect(result.turnActivatedIds).toEqual([]);
    expect(result.mergedSkillIds).toEqual([]);
  });

  it('手动 /id 进入本轮激活，并带上伴随的知识库 skill', () => {
    const result = resolveTurnSkills([user('/web-design 做一版官网')], { log: false });
    expect(result.manualTokenIds).toContain('web-design');
    expect(result.turnActivatedIds).toEqual(expect.arrayContaining(['web-design', 'design-md']));
  });

  it('不可调用的 /id 不记入手动令牌', () => {
    const result = resolveTurnSkills([user('/design-md')], { log: false });
    expect(result.manualTokenIds).not.toContain('design-md');
  });

  it('粘滞 id 只增不减，本轮未激活的历史 id 仍保留', () => {
    const history: UIMessage = {
      id: 'old',
      role: 'assistant',
      parts: [{ type: 'text', text: '好' }],
      metadata: { skillIds: ['brandkit'] },
    };
    const result = resolveTurnSkills([history, user('今天聊聊别的')], { log: false });
    expect(result.turnActivatedIds).not.toContain('brandkit');
    expect(result.mergedSkillIds).toContain('brandkit');
  });

  it('意图达到阈值时并入自动激活', () => {
    const result = resolveTurnSkills([user('帮我做一张品牌规范板')], { log: false });
    expect(result.manualTokenIds).toEqual([]);
    expect(result.autoIds).toContain('brandkit');
    expect(result.turnActivatedIds).toContain('brandkit');
  });
});
