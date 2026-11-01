import type { NodeOutputMap } from './types';

const TEMPLATE_PATTERN = /\{\{\s*([A-Za-z0-9_-]+)\.([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/**
 * 把提示词里的 `{{节点id.字段}}` 换成已完成节点的输出。
 * 引用尚未执行或不存在的字段时换成空字符串。
 */
export function interpolateTemplate(template: string, outputs: NodeOutputMap): string {
  return template.replace(TEMPLATE_PATTERN, (_match, nodeId: string, field: string) => {
    return outputs[nodeId]?.[field] ?? '';
  });
}
