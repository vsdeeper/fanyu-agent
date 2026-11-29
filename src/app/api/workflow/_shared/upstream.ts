import {
  LLM_OUTPUT_FIELD,
  VOICE_READ_AUDIO_FIELD,
  VOICE_READ_AUDIO_LABEL,
  VOICE_READ_VOICE_FIELD,
  VOICE_READ_VOICE_LABEL,
} from './constants';
import { TEXT_FIELD_LABEL } from './template';
import type { WorkflowGraph } from './types';
import { getStartVariableLabel } from './variable-label';

export type UpstreamField = {
  nodeId: string;
  nodeTitle: string;
  /** 保存和运行用的字段键。 */
  field: string;
  /** 下拉和提示词里显示的名字。开始节点用变量名，正文固定是「文本」。 */
  fieldLabel: string;
};

/**
 * 列出某个节点沿入边能到达的上游输出字段，供提示词和条件选择。
 * 用访问集挡住编辑过程中尚未保存的环。
 */
export function listUpstreamFields(graph: WorkflowGraph, nodeId: string): UpstreamField[] {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const incoming = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = incoming.get(edge.target) ?? [];
    list.push(edge.source);
    incoming.set(edge.target, list);
  }

  const fields: UpstreamField[] = [];
  const seen = new Set<string>();
  const queue = [...(incoming.get(nodeId) ?? [])];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId || seen.has(currentId) || currentId === nodeId) continue;
    seen.add(currentId);
    const node = byId.get(currentId);
    if (!node) continue;

    if (node.data.kind === 'start') {
      for (const variable of node.data.variables) {
        fields.push({
          nodeId: node.id,
          nodeTitle: node.data.title,
          field: variable.key,
          fieldLabel: getStartVariableLabel(variable),
        });
      }
    } else if (node.data.kind === 'voiceRead') {
      fields.push(
        {
          nodeId: node.id,
          nodeTitle: node.data.title,
          field: VOICE_READ_AUDIO_FIELD,
          fieldLabel: VOICE_READ_AUDIO_LABEL,
        },
        {
          nodeId: node.id,
          nodeTitle: node.data.title,
          field: VOICE_READ_VOICE_FIELD,
          fieldLabel: VOICE_READ_VOICE_LABEL,
        },
      );
    } else if (node.data.kind === 'llm' || node.data.kind === 'confirm') {
      fields.push({
        nodeId: node.id,
        nodeTitle: node.data.title,
        field: LLM_OUTPUT_FIELD,
        fieldLabel: TEXT_FIELD_LABEL,
      });
    }

    for (const sourceId of incoming.get(currentId) ?? []) {
      if (!seen.has(sourceId)) queue.push(sourceId);
    }
  }

  return fields;
}
