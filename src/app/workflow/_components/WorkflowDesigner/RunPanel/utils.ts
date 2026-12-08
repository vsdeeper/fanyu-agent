import {
  LLM_OUTPUT_FIELD,
  WORKFLOW_CHOICES_SOURCE_FIELD,
  WORKFLOW_SOURCES_FIELD,
} from '@/app/api/workflow/_shared/constants';
import {
  parseWorkflowChoices,
  readIncomingChoiceText,
  type WorkflowChoice,
} from '@/app/api/workflow/_shared/choices';
import type {
  ConfirmMode,
  NodeOutputMap,
  WorkflowNodeKind,
} from '@/app/api/workflow/_shared/types';

export type RestoredRunEntry = {
  nodeId: string;
  status: 'done';
  text: string;
  outputs?: Record<string, string>;
};

/**
 * 把已落库的节点输出还原成运行卡片。
 * 大模型和确认的正文放进 text，这样弹框里的 Markdown 与当场跑完一致；其余节点留在 outputs。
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
    // 选项与参考来源 JSON 一并保留，供确认卡和查看弹窗解析；其余字段不进卡片
    const restoredFields: Record<string, string> = {};
    if (outputs[WORKFLOW_CHOICES_SOURCE_FIELD]) {
      restoredFields[WORKFLOW_CHOICES_SOURCE_FIELD] = outputs[WORKFLOW_CHOICES_SOURCE_FIELD];
    }
    if (outputs[WORKFLOW_SOURCES_FIELD]) {
      restoredFields[WORKFLOW_SOURCES_FIELD] = outputs[WORKFLOW_SOURCES_FIELD];
    }
    entries.push({
      nodeId,
      status: 'done',
      text,
      ...(Object.keys(restoredFields).length > 0
        ? { outputs: restoredFields }
        : text
          ? {}
          : { outputs }),
    });
  }
  return entries;
}

/** 运行卡片正文放哪。模型正文不进右侧栏；确认卡单独展开后重置。 */
export type RunBodyMode = 'modal' | 'confirm' | 'plain';

/**
 * 大模型、声音朗读和结束节点只留状态，点标题看弹框。
 * 确认卡不进弹框。已经跑过的卡先锁住，重置后才能改并从这个节点继续。
 */
export function runBodyMode(kind: WorkflowNodeKind | undefined): RunBodyMode {
  if (kind === 'confirm') return 'confirm';
  if (kind === 'llm' || kind === 'end' || kind === 'voiceRead') return 'modal';
  return 'plain';
}

/**
 * 运行卡片标题上的状态。大模型和声音朗读会请求接口，才需要标运行中、已完成或失败。
 * 开始、确认、条件和结束不调接口，标题不带状态。
 */
export function runStatusSuffix(
  kind: WorkflowNodeKind | undefined,
  status: 'running' | 'done' | 'failed' | undefined,
): string {
  if (kind !== 'llm' && kind !== 'voiceRead') return '';
  if (status === 'running') return ' · 运行中';
  if (status === 'done') return ' · 已完成';
  if (status === 'failed') return ' · 运行失败';
  return '';
}

export type ConfirmNodeRef = {
  id: string;
  mode: ConfirmMode;
};

export type ConfirmCardModel = {
  nodeId: string;
  mode: ConfirmMode;
  choices: WorkflowChoice[];
  /** 已经写入该确认节点的正文。当前暂停还没写入时，文本模式用预览。 */
  savedText: string;
  active: boolean;
};

function outputsFromEntries(
  entries: { nodeId: string; text: string; outputs?: Record<string, string> }[],
): NodeOutputMap {
  const outputs: NodeOutputMap = {};
  for (const entry of entries) {
    const fields = { ...(entry.outputs ?? {}) };
    if (entry.text) fields[LLM_OUTPUT_FIELD] = entry.text;
    if (Object.keys(fields).length > 0) outputs[entry.nodeId] = fields;
  }
  return outputs;
}

function entryText(entry: { text: string; outputs?: Record<string, string> } | undefined): string {
  if (!entry) return '';
  return entry.text || entry.outputs?.[LLM_OUTPUT_FIELD] || '';
}

/**
 * 按执行顺序列出确认卡。
 * 已经跑过的卡用上游 optionsJson 重算选项；当前暂停还没落卡时补在最后。
 */
export function buildConfirmCards(
  confirmNodes: ConfirmNodeRef[],
  edges: { source: string; target: string }[],
  entries: { nodeId: string; text: string; outputs?: Record<string, string> }[],
  paused: { nodeId: string; mode: ConfirmMode; preview: string; choices: WorkflowChoice[] } | null,
): ConfirmCardModel[] {
  const byId = new Map(confirmNodes.map((node) => [node.id, node]));
  const outputs = outputsFromEntries(entries);
  const cards: ConfirmCardModel[] = [];
  const seen = new Set<string>();

  const push = (nodeId: string, active: boolean) => {
    const node = byId.get(nodeId);
    if (!node || seen.has(nodeId)) return;
    seen.add(nodeId);
    const entry = entries.find((item) => item.nodeId === nodeId);
    const saved = entryText(entry);
    if (active && paused) {
      cards.push({
        nodeId,
        mode: paused.mode,
        choices: paused.choices,
        savedText: saved || (paused.mode === 'text' ? paused.preview : ''),
        active: true,
      });
      return;
    }
    const preview = readIncomingChoiceText(
      {
        nodes: [],
        edges: edges.map((edge, index) => ({ id: String(index), ...edge })),
      },
      nodeId,
      outputs,
    );
    cards.push({
      nodeId,
      mode: node.mode,
      choices: node.mode === 'choice' ? parseWorkflowChoices(preview) : [],
      savedText: saved,
      active: false,
    });
  };

  for (const entry of entries) {
    if (byId.has(entry.nodeId)) push(entry.nodeId, paused?.nodeId === entry.nodeId);
  }
  if (paused) push(paused.nodeId, true);
  return cards;
}
