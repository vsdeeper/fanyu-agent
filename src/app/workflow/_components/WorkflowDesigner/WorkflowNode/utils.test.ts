import { describe, expect, it } from 'vitest';
import { branchHandleStyle, endOutputNames } from './utils';

describe('endOutputNames', () => {
  it('多个输出名用英文逗号连接', () => {
    expect(endOutputNames([{ name: 'result' }, { name: 'summary' }])).toBe('result,summary');
  });

  it('没有输出时为空', () => {
    expect(endOutputNames([])).toBe('');
  });
});

describe('branchHandleStyle', () => {
  it('横向用 top 对齐行', () => {
    expect(branchHandleStyle('horizontal', 1, 3)).toEqual({ top: 86 });
  });

  it('竖向按分支均分底边', () => {
    expect(branchHandleStyle('vertical', 0, 3)).toEqual({ left: '25%' });
    expect(branchHandleStyle('vertical', 2, 3)).toEqual({ left: '75%' });
  });
});
