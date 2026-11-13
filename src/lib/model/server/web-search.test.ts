import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import {
  buildDeepseekSearchUrl,
  clampDeepseekSearchQuery,
  formatDeepseekSearchForModel,
  mapDeepseekSearchResults,
} from './web-search';

describe('buildDeepseekSearchUrl', () => {
  it('Base URL 未带 /v1 时补上', () => {
    expect(buildDeepseekSearchUrl('https://api.deepseek.com')).toBe(
      'https://api.deepseek.com/v1/tools/search',
    );
  });

  it('Base URL 已带 /v1 时不再重复', () => {
    expect(buildDeepseekSearchUrl('https://api.deepseek.com/v1/')).toBe(
      'https://api.deepseek.com/v1/tools/search',
    );
  });
});

describe('clampDeepseekSearchQuery', () => {
  it('超过 128 个字符时截断', () => {
    const query = '搜'.repeat(130);
    expect(Array.from(clampDeepseekSearchQuery(query))).toHaveLength(128);
  });
});

describe('mapDeepseekSearchResults', () => {
  it('映射摘要、短摘要、站点与分数，并丢掉无链接条目', () => {
    const results = mapDeepseekSearchResults({
      results: [
        {
          title: 'DeepSeek',
          url: 'https://example.com/a',
          snippet: '短',
          summary: '长摘要',
          site_name: 'Example',
          site_icon: 'https://example.com/icon.png',
          date: '2026-06-01T00:00:00+00:00',
          rerank_score: 2.4,
          authority: 3,
        },
        { title: '无链接', snippet: 'x' },
        { url: 'https://example.com/b' },
      ],
    });

    expect(results).toEqual([
      {
        title: 'DeepSeek',
        link: 'https://example.com/a',
        content: '长摘要',
        snippet: '短',
        siteName: 'Example',
        siteIcon: 'https://example.com/icon.png',
        publishDate: '2026-06-01T00:00:00+00:00',
        rerankScore: 2.4,
        authority: 3,
      },
    ]);
  });

  it('站点名为 null 时省略', () => {
    const results = mapDeepseekSearchResults({
      results: [{ title: 'A', url: 'https://example.com/a', site_name: null, site_icon: null }],
    });
    expect(results[0]).toEqual({
      title: 'A',
      link: 'https://example.com/a',
      content: '',
    });
  });
});

describe('formatDeepseekSearchForModel', () => {
  it('回喂全文摘要并说明分数刻度', () => {
    const text = formatDeepseekSearchForModel([
      {
        title: '标题',
        link: 'https://example.com/a',
        content: '完整摘要不截断',
        rerankScore: 1.8,
        authority: -1,
      },
    ]);
    expect(text).toContain('大于等于 1.5 是优质结果');
    expect(text).toContain('大于等于 3 是极权威');
    expect(text).toContain('摘要：完整摘要不截断');
    expect(text).toContain('相关度：1.8；权威性：-1');
  });
});
