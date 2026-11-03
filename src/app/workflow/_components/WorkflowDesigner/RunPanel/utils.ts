import { LLM_OUTPUT_FIELD } from '@/app/api/workflow/_shared/constants';
import type { NodeOutputMap, WorkflowNodeKind } from '@/app/api/workflow/_shared/types';

export type EndOutputRef = {
  endNodeId: string;
  sourceNodeId: string;
  sourceField: string;
};

export type RestoredRunEntry = {
  nodeId: string;
  status: 'done';
  text: string;
  outputs?: Record<string, string>;
};

/**
 * 把已落库的节点输出还原成运行卡片。
 * 大模型和确认的正文放进 text，这样 Markdown 和结束节点折叠与当场跑完一致；其余节点留在 outputs。
 * 顺序沿用写入顺序，即当时的执行顺序。图里已删除的节点不再出现。
 */
export function entriesFromOutputs(
  nodeOutputs: NodeOutputMap,
  kinds: Record<string, WorkflowNodeKind>,
): RestoredRunEntry[] {
  const entries: RestoredRunEntry[] = [];
  for (const [nodeId, outputs] of Object.entries(nodeOutputs)) {
    const kind = kinds[nodeId];
    if (!kind) continue;
    const text = kind === 'llm' || kind === 'confirm' ? (outputs[LLM_OUTPUT_FIELD] ?? '') : '';
    entries.push({
      nodeId,
      status: 'done',
      text,
      ...(text ? {} : { outputs }),
    });
  }
  return entries;
}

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
