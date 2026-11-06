import type { CSSProperties } from 'react';
import type { WorkflowDirection } from '@/app/api/workflow/_shared/types';

/** 结束节点摘要：输出配置里的输出名，多个用英文逗号连接。 */
export function endOutputNames(outputs: readonly { name: string }[]): string {
  return outputs.map((item) => item.name).join(',');
}

/**
 * 条件分支出口的位置。
 * 横向贴在右侧并与每一行对齐；竖向改到节点底边，按分支数均分。
 */
export function branchHandleStyle(
  direction: WorkflowDirection,
  index: number,
  count: number,
): CSSProperties {
  if (direction === 'vertical') {
    return { left: `${((index + 1) / (count + 1)) * 100}%` };
  }
  return { top: 64 + index * 22 };
}
