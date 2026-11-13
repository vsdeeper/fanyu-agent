import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';

import {
  deriveHeuristicTitle,
  getFirstUserText,
  getLatestUserText,
  getLlmTitleSource,
} from './title';

function user(text: string, id = 'u1'): UIMessage {
  return { id, role: 'user', parts: [{ type: 'text', text }] };
}

describe('getFirstUserText / getLatestUserText', () => {
  it('分别取第一条和最后一条用户原文', () => {
    const messages: UIMessage[] = [
      { id: 'a0', role: 'assistant', parts: [{ type: 'text', text: '助手' }] },
      user('  第一句  ', 'u1'),
      user('最后一句', 'u2'),
    ];
    expect(getFirstUserText(messages)).toBe('  第一句  ');
    expect(getLatestUserText(messages)).toBe('最后一句');
    expect(getFirstUserText([])).toBe('');
    expect(getLatestUserText([])).toBe('');
  });
});

describe('deriveHeuristicTitle', () => {
  it('折叠空白，并把可调用技能换成中文名', () => {
    expect(deriveHeuristicTitle('  你好   世界  ')).toBe('你好 世界');
    expect(deriveHeuristicTitle('/brandkit 做品牌')).toBe('品牌规范板 做品牌');
    expect(deriveHeuristicTitle('/design-md 写文档')).toBe('/design-md 写文档');
    expect(deriveHeuristicTitle('   ')).toBeUndefined();
  });
});

describe('getLlmTitleSource', () => {
  it('极短、空正文时不送模型', () => {
    expect(getLlmTitleSource('你好')).toBeUndefined();
    expect(getLlmTitleSource('/brandkit')).toBeUndefined();
    expect(getLlmTitleSource('')).toBeUndefined();
  });

  it('正文够长时返回正文，技能名只作补充且去重', () => {
    const plain = '帮我做一套完整的茶饮品牌视觉规范';
    expect(getLlmTitleSource(plain)).toBe(plain);
    expect(getLlmTitleSource(`/brandkit /brandkit ${plain}`)).toBe(`${plain}（技能：品牌规范板）`);
  });
});
