import { describe, expect, it } from 'vitest';

import {
  DE_AI_FLAVOR_ARTICLE_POLISH,
  DE_AI_FLAVOR_NARRATIVE_POLISH,
} from '@/app/api/studio/_shared/polish';

describe('polish', () => {
  it('只改已有正文，不套写作禁令', () => {
    expect(DE_AI_FLAVOR_ARTICLE_POLISH).toContain('改已有正文，不是重写');
    expect(DE_AI_FLAVOR_ARTICLE_POLISH).toContain('初步临床证据');
    expect(DE_AI_FLAVOR_ARTICLE_POLISH).not.toContain('背景→意义→展望');
    expect(DE_AI_FLAVOR_NARRATIVE_POLISH).toContain('不改已经发生的情节');
    expect(DE_AI_FLAVOR_NARRATIVE_POLISH).not.toContain('降维打击');
  });
});
