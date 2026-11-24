import { describe, expect, it } from 'vitest';
import { formatSourceDate, isHttpSourceUrl, parseWorkflowSources } from './utils';

describe('parseWorkflowSources', () => {
  it('解析合法来源数组', () => {
    const raw = JSON.stringify([
      { title: '甲', url: 'https://a.test', blurb: '摘要' },
      { title: '乙', url: 'https://b.test' },
    ]);
    expect(parseWorkflowSources(raw)).toEqual([
      { title: '甲', url: 'https://a.test', blurb: '摘要' },
      { title: '乙', url: 'https://b.test' },
    ]);
  });

  it('过滤缺标题或链接的条目', () => {
    const raw = JSON.stringify([
      { title: '无链接' },
      { url: 'https://x.test' },
      { title: '', url: 'https://y.test' },
      { title: '丙', url: 'https://c.test' },
    ]);
    expect(parseWorkflowSources(raw)).toEqual([{ title: '丙', url: 'https://c.test' }]);
  });

  it('空值、损坏 JSON 或非数组返回空数组', () => {
    expect(parseWorkflowSources(undefined)).toEqual([]);
    expect(parseWorkflowSources('')).toEqual([]);
    expect(parseWorkflowSources('{bad json')).toEqual([]);
    expect(parseWorkflowSources(JSON.stringify({ not: 'array' }))).toEqual([]);
  });
});

describe('isHttpSourceUrl', () => {
  it('只接受 http 和 https', () => {
    expect(isHttpSourceUrl('https://a.test/path')).toBe(true);
    expect(isHttpSourceUrl('http://a.test')).toBe(true);
    expect(isHttpSourceUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpSourceUrl('not a url')).toBe(false);
  });
});

describe('formatSourceDate', () => {
  it('完整 ISO 时间只取到日', () => {
    expect(formatSourceDate('2026-07-20T16:00:00.000+00:00')).toBe('2026-07-20');
    expect(formatSourceDate(' 2026-07-20T08:00:00Z ')).toBe('2026-07-20');
  });

  it('已是日期串时原样返回', () => {
    expect(formatSourceDate('2026-07-20')).toBe('2026-07-20');
  });
});
