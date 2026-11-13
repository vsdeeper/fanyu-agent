import { describe, expect, it } from 'vitest';
import { getStartVariableLabel } from './variable-label';

describe('getStartVariableLabel', () => {
  it('优先返回变量名', () => {
    expect(getStartVariableLabel({ key: 'input', name: '提示词' })).toBe('提示词');
  });

  it('变量名空白或缺失时回退 key', () => {
    expect(getStartVariableLabel({ key: 'input', name: '  ' })).toBe('input');
    expect(getStartVariableLabel({ key: 'input', name: undefined as unknown as string })).toBe(
      'input',
    );
  });
});
