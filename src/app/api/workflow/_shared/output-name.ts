import { DUPLICATE_OUTPUT_NAME_MESSAGE, EMPTY_OUTPUT_NAME_MESSAGE } from './constants';

/**
 * 结束输出名：去掉空白后不能为空，同一节点内也不能重复。
 * 合法时返回 null。
 */
export function findEndOutputNameIssue(outputs: readonly unknown[]): string | null {
  const seen = new Set<string>();
  for (const item of outputs) {
    const raw =
      item && typeof item === 'object' && 'name' in item
        ? (item as { name?: unknown }).name
        : undefined;
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (!name) return EMPTY_OUTPUT_NAME_MESSAGE;
    if (seen.has(name)) return DUPLICATE_OUTPUT_NAME_MESSAGE;
    seen.add(name);
  }
  return null;
}

/**
 * 在通用结构校验之前先看原始图里的结束输出名。
 * 空名字会被 schema 的长度限制收成「流程图无效」，这里单独说出来。
 */
export function findEndOutputNameIssueInGraph(input: unknown): string | null {
  if (!input || typeof input !== 'object' || !('nodes' in input)) return null;
  const nodes = (input as { nodes?: unknown }).nodes;
  if (!Array.isArray(nodes)) return null;

  for (const node of nodes) {
    if (!node || typeof node !== 'object' || !('data' in node)) continue;
    const data = (node as { data?: unknown }).data;
    if (!data || typeof data !== 'object') continue;
    if ((data as { kind?: unknown }).kind !== 'end') continue;
    const outputs = (data as { outputs?: unknown }).outputs;
    if (!Array.isArray(outputs)) continue;
    const issue = findEndOutputNameIssue(outputs);
    if (issue) return issue;
  }
  return null;
}
