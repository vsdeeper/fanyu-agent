import { describe, expect, it } from 'vitest';
import { parseSkillTokensInText } from './parse-tokens';

describe('parseSkillTokensInText', () => {
  it('空文本返回空数组', () => {
    expect(parseSkillTokensInText('')).toEqual([]);
  });

  it('把可调用 skill 切成 tag，并保留前后文本', () => {
    const segments = parseSkillTokensInText('请用 /brandkit 做规范板');
    expect(segments).toEqual([
      { type: 'text', value: '请用 ' },
      { type: 'skill', id: 'brandkit', name: '品牌规范板', icon: undefined },
      { type: 'text', value: ' 做规范板' },
    ]);
  });

  it('不可调用的 /id 保留为原文', () => {
    expect(parseSkillTokensInText('/design-md')).toEqual([{ type: 'text', value: '/design-md' }]);
  });

  it('未知 id 保留为原文', () => {
    const segments = parseSkillTokensInText('看看 /not-a-skill');
    expect(segments.every((segment) => segment.type === 'text')).toBe(true);
    const text = segments.map((segment) => (segment.type === 'text' ? segment.value : '')).join('');
    expect(text).toBe('看看 /not-a-skill');
  });

  it('紧贴文字的斜杠不切成令牌', () => {
    expect(parseSkillTokensInText('路径a/brandkit')).toEqual([
      { type: 'text', value: '路径a/brandkit' },
    ]);
  });
});
