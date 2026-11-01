import { describe, expect, it } from 'vitest';

import { parseExplicitImageQuality } from './explicit-image-quality';

const POSTER_REQUEST = '参考图1视觉风格，根据以上内容生成图文，插画风格，2K，3:4';

describe('parseExplicitImageQuality', () => {
  it('只写了尺寸和比例时不识别质量', () => {
    expect(parseExplicitImageQuality(POSTER_REQUEST)).toBeUndefined();
    expect(parseExplicitImageQuality(`长文案……\n${POSTER_REQUEST}`)).toBeUndefined();
  });

  it('正文里的「高质量」不当成改档', () => {
    expect(parseExplicitImageQuality('标题：高质量睡眠指南，2K，3:4')).toBeUndefined();
  });

  it('逗号参数、指令和 quality= 能识别档位', () => {
    expect(parseExplicitImageQuality('插画风格，2K，3:4，最高质量')).toBe('max');
    expect(parseExplicitImageQuality('这张用超高质量再出一版')).toBe('xhigh');
    expect(parseExplicitImageQuality('质量改成 low')).toBe('low');
    expect(parseExplicitImageQuality('quality=xhigh')).toBe('xhigh');
    expect(parseExplicitImageQuality('画质：中等质量')).toBe('medium');
  });

  it('空文本不识别', () => {
    expect(parseExplicitImageQuality(undefined)).toBeUndefined();
    expect(parseExplicitImageQuality('   ')).toBeUndefined();
  });
});
