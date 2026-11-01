import { LLM_OUTPUT_FIELD } from '@/app/api/workflow/_shared/constants';
import type { WorkflowNodeKind } from '@/app/api/workflow/_shared/types';

export type EndOutputRef = {
  endNodeId: string;
  sourceNodeId: string;
  sourceField: string;
};

/**
 * 结束节点完成后，被它拿去当结果的大模型正文不再在过程卡片里重复展示。
 * 生成过程中结束节点尚未完成，大模型卡片仍保留流式正文。
 */
export function foldedLlmIds(
  entries: { nodeId: string; status: 'running' | 'done' }[],
  kinds: Record<string, WorkflowNodeKind>,
  endOutputs: EndOutputRef[],
): Set<string> {
  const finishedEnds = new Set(
    entries
      .filter((entry) => kinds[entry.nodeId] === 'end' && entry.status === 'done')
      .map((entry) => entry.nodeId),
  );
  const folded = new Set<string>();
  for (const output of endOutputs) {
    if (!finishedEnds.has(output.endNodeId)) continue;
    if (output.sourceField !== LLM_OUTPUT_FIELD) continue;
    if (kinds[output.sourceNodeId] !== 'llm') continue;
    folded.add(output.sourceNodeId);
  }
  return folded;
}
