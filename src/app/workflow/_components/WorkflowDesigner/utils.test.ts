import { describe, expect, it } from 'vitest';
import { createDefaultGraph } from '@/app/api/workflow/_shared/default-graph';
import { contentSnapshot } from './utils';

describe('contentSnapshot', () => {
  it('缺省方向和横向是同一份内容', () => {
    const graph = createDefaultGraph();
    const named = { ...graph, direction: 'horizontal' as const };
    expect(contentSnapshot('测试', graph)).toBe(contentSnapshot('测试', named));
  });

  it('改成竖向算作内容变化', () => {
    const graph = createDefaultGraph();
    const vertical = { ...graph, direction: 'vertical' as const };
    expect(contentSnapshot('测试', graph)).not.toBe(contentSnapshot('测试', vertical));
  });
});
