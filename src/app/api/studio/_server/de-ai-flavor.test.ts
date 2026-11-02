import { describe, expect, it } from 'vitest';

import {
  DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS,
  DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS,
} from '@/app/api/studio/_shared/de-ai-flavor';

describe('de-ai-flavor', () => {
  it('共用核同时出现在文章段和叙事段', () => {
    for (const instructions of [
      DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS,
      DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS,
    ]) {
      expect(instructions).toContain('删除测试');
      expect(instructions).toContain('禁止同义词轮换');
      expect(instructions).toContain('不规定短句比例');
      expect(instructions).toContain('不要求破折号配额');
    }
  });

  it('临床和本文腔只在文章段，复述独白和章末钩子只在叙事规则里', () => {
    const articleHead = DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS.split('【叙事文体附加】')[0] ?? '';

    expect(DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS).toContain('初步临床证据');
    expect(DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS).toContain('本文整理');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).not.toContain('初步临床证据');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).not.toContain('本文整理');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).not.toContain('降维打击');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).not.toContain('破圈');

    expect(articleHead).not.toContain('忽然意识到');
    expect(articleHead).not.toContain('章末钩子');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).toContain('忽然意识到');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).toContain('章末钩子');
    expect(DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS).toContain('【叙事文体附加】');
    expect(DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS).toContain('忽然意识到');
    expect(DE_AI_FLAVOR_ARTICLE_INSTRUCTIONS).not.toContain('【润色】');
    expect(DE_AI_FLAVOR_NARRATIVE_INSTRUCTIONS).not.toContain('【润色】');
  });
});
