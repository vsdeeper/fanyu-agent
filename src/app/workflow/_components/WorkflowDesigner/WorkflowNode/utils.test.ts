import { describe, expect, it } from 'vitest';
import { branchHandleStyle } from './utils';

describe('branchHandleStyle', () => {
  it('横向用 top 对齐行', () => {
    expect(branchHandleStyle('horizontal', 1, 3)).toEqual({ top: 86 });
  });

  it('竖向按分支均分底边', () => {
    expect(branchHandleStyle('vertical', 0, 3)).toEqual({ left: '25%' });
    expect(branchHandleStyle('vertical', 2, 3)).toEqual({ left: '75%' });
  });
});
