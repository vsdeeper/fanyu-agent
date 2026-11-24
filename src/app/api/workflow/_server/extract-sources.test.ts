import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  alignSourcesWithCitations,
  extractCitedUrls,
  extractSourcesFromToolOutput,
  normalizeSourceUrl,
  renumberCitations,
  sourceFromUrlPart,
  WorkflowSourceCollector,
} from './extract-sources';

describe('extractSourcesFromToolOutput', () => {
  it('提取标题链接摘要日期，缺失字段不带对应项', () => {
    const sources = extractSourcesFromToolOutput({
      ok: true,
      results: [
        { title: '甲', link: 'https://a.test', snippet: '摘要甲', publishDate: '2026-01-01' },
        { title: '乙', link: 'https://b.test' },
      ],
    });
    expect(sources).toEqual([
      { title: '甲', url: 'https://a.test', blurb: '摘要甲', publishedAt: '2026-01-01' },
      { title: '乙', url: 'https://b.test' },
    ]);
  });

  it('缺链接丢弃，缺标题用链接兜底', () => {
    const sources = extractSourcesFromToolOutput({
      ok: true,
      results: [
        { title: '无链接' },
        { link: 'https://x.test' },
        { title: '丙', link: 'https://c.test' },
      ],
    });
    expect(sources).toEqual([
      { title: 'https://x.test', url: 'https://x.test' },
      { title: '丙', url: 'https://c.test' },
    ]);
  });

  it('output 结构非法时返回空数组', () => {
    expect(extractSourcesFromToolOutput(null)).toEqual([]);
    expect(extractSourcesFromToolOutput({ ok: false })).toEqual([]);
    expect(extractSourcesFromToolOutput({ ok: true, results: {} })).toEqual([]);
  });
});

describe('sourceFromUrlPart', () => {
  it('转换 url 类型 source，缺标题时退回链接', () => {
    expect(
      sourceFromUrlPart({ type: 'source', sourceType: 'url', url: 'https://a.test', title: '甲' }),
    ).toEqual({ title: '甲', url: 'https://a.test' });
    expect(sourceFromUrlPart({ type: 'source', sourceType: 'url', url: 'https://a.test' })).toEqual(
      {
        title: 'https://a.test',
        url: 'https://a.test',
      },
    );
  });

  it('非 url 类型或无链接返回 null', () => {
    expect(sourceFromUrlPart({ type: 'source', sourceType: 'document' })).toBeNull();
    expect(sourceFromUrlPart({ type: 'source', sourceType: 'url' })).toBeNull();
    expect(sourceFromUrlPart({ type: 'other' })).toBeNull();
  });
});

describe('WorkflowSourceCollector', () => {
  it('按 url 去重并保留首次出现顺序', () => {
    const collector = new WorkflowSourceCollector();
    collector.add({ title: '甲', url: 'https://a.test' });
    collector.add(null);
    collector.add({ title: '重复', url: 'https://a.test' });
    collector.addMany([
      { title: '乙', url: 'https://b.test' },
      { title: '乙重复', url: 'https://b.test' },
    ]);
    expect(collector.values).toEqual([
      { title: '甲', url: 'https://a.test' },
      { title: '乙', url: 'https://b.test' },
    ]);
  });
});

describe('extractCitedUrls', () => {
  it('按出现顺序提取去重的引用链接', () => {
    const text = [
      '结论一[1](https://a.test)',
      '结论二[2](https://b.test)',
      '重复[3](https://a.test)',
      '普通文本',
    ].join('\n');
    expect(extractCitedUrls(text)).toEqual(['https://a.test', 'https://b.test']);
  });

  it('链接里的一层括号按完整地址提取', () => {
    const url = 'https://zh.wikipedia.org/wiki/苹果_(水果)';
    expect(extractCitedUrls(`参见[1](${url})。`)).toEqual([url]);
  });

  it('容忍括号内空格，非数字锚文本和非 http 链接不提取', () => {
    expect(extractCitedUrls('[1]( https://c.test )')).toEqual(['https://c.test']);
    expect(extractCitedUrls('[x](ftp://d.test)')).toEqual([]);
    expect(extractCitedUrls('[官方文档](https://docs.test)')).toEqual([]);
    expect(extractCitedUrls('![封面](https://cdn.test/a.png)')).toEqual([]);
  });

  it('围栏内的链接不提取，未闭合围栏直到文末都不算', () => {
    const text = [
      '结论[2](https://a.test)',
      '```json',
      '{"detail":"依据[9](https://b.test)"}',
      '```',
      '再看[8](https://c.test)',
      '```',
      '见[1](https://d.test)',
    ].join('\n');
    expect(extractCitedUrls(text)).toEqual(['https://a.test', 'https://c.test']);
  });
});

describe('renumberCitations', () => {
  it('按首次出现顺序连续编号，重复引用复用同一编号', () => {
    const text = 'a[29](https://x.test) b[1](https://y.test) c[3](https://x.test)';
    expect(renumberCitations(text)).toBe(
      'a[1](https://x.test) b[2](https://y.test) c[1](https://x.test)',
    );
  });

  it('容忍括号内空格，重写后保留可点链接', () => {
    expect(renumberCitations('[8]( https://z.test )')).toBe('[1](https://z.test)');
  });

  it('链接里的一层括号整段重写，不截断也不残留括号', () => {
    const url = 'https://zh.wikipedia.org/wiki/苹果_(水果)';
    expect(renumberCitations(`参见[8](${url})。`)).toBe(`参见[1](${url})。`);
  });

  it('无脚注或非 http 链接时原样返回', () => {
    expect(renumberCitations('纯文本无脚注')).toBe('纯文本无脚注');
    expect(renumberCitations('[1](ftp://z.test)')).toBe('[1](ftp://z.test)');
  });

  it('描述性链接和图片原样保留', () => {
    const text = [
      '详见[官方文档](https://docs.test/guide)',
      '![封面](https://cdn.test/a.png)',
      '![1](https://cdn.test/b.png)',
    ].join('\n');
    expect(renumberCitations(text)).toBe(text);
  });

  it('选项 JSON 里的链接不重写，围栏外脚注从 1 连续编号', () => {
    const json = JSON.stringify(
      {
        options: [
          {
            id: '1',
            title: '方向',
            summary: '摘要',
            detail: '依据[9](https://b.test/doc)展开',
          },
        ],
      },
      null,
      2,
    );
    const text = ['结论见[2](https://a.test/news)。', '', '```json', json, '```'].join('\n');
    const renumbered = renumberCitations(text);
    expect(renumbered).toContain('结论见[1](https://a.test/news)。');
    const fenced = renumbered.match(/```json\s*([\s\S]*?)```/);
    expect(fenced?.[1]?.trim()).toBe(json);
    expect(JSON.parse(fenced?.[1] ?? '')).toEqual(JSON.parse(json));
    expect(extractCitedUrls(renumbered)).toEqual(['https://a.test/news']);
  });
});

describe('normalizeSourceUrl', () => {
  it('协议归一、host 小写、去 www、去 fragment 与尾斜杠', () => {
    expect(normalizeSourceUrl('http://WWW.Example.test/path/#section')).toBe(
      'https://example.test/path',
    );
    expect(normalizeSourceUrl('https://example.test/path/')).toBe('https://example.test/path');
  });

  it('剔除跟踪参数并对其余查询参数排序', () => {
    expect(normalizeSourceUrl('https://example.test/p?b=2&utm_source=x&a=1&spm=abc')).toBe(
      'https://example.test/p?a=1&b=2',
    );
  });

  it('from、for、ch 是内容参数，不同取值不成同一条', () => {
    expect(normalizeSourceUrl('https://shop.test/list?for=women&utm_source=x')).toBe(
      'https://shop.test/list?for=women',
    );
    expect(normalizeSourceUrl('https://shop.test/list?for=men')).not.toBe(
      normalizeSourceUrl('https://shop.test/list?for=women'),
    );
    expect(normalizeSourceUrl('https://news.test/a?from=2020&ch=1')).toBe(
      'https://news.test/a?ch=1&from=2020',
    );
  });

  it('非法链接退回小写原始字符串', () => {
    expect(normalizeSourceUrl('not-a-url')).toBe('not-a-url');
  });
});

describe('alignSourcesWithCitations', () => {
  it('按引用顺序排列，未匹配的引用用链接兜底，数量与引用一致', () => {
    const sources = [
      { title: '甲', url: 'https://a.test' },
      { title: '乙', url: 'https://b.test' },
      { title: '丙', url: 'https://c.test' },
    ];
    const aligned = alignSourcesWithCitations(sources, [
      'https://c.test',
      'https://a.test',
      'https://missing.test',
    ]);
    expect(aligned).toEqual([
      { title: '丙', url: 'https://c.test' },
      { title: '甲', url: 'https://a.test' },
      { title: 'https://missing.test', url: 'https://missing.test' },
    ]);
  });

  it('括号链接按完整地址对上来源', () => {
    const url = 'https://zh.wikipedia.org/wiki/苹果_(水果)';
    const text = `参见[8](${url})。`;
    expect(alignSourcesWithCitations([{ title: '维基', url }], extractCitedUrls(text))).toEqual([
      { title: '维基', url },
    ]);
  });

  it('归一化后仍能匹配：协议、尾斜杠、跟踪参数差异不丢条目', () => {
    const sources = [
      { title: '甲', url: 'https://example.test/path' },
      { title: '空标题来源', url: 'https://example.test/empty' },
    ];
    const aligned = alignSourcesWithCitations(sources, [
      'http://example.test/path/?utm_source=feed',
      'https://example.test/empty',
    ]);
    expect(aligned).toEqual([
      { title: '甲', url: 'http://example.test/path/?utm_source=feed' },
      { title: '空标题来源', url: 'https://example.test/empty' },
    ]);
  });
});
