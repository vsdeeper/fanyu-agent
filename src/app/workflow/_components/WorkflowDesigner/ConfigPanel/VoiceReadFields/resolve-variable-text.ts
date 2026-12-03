import { LLM_OUTPUT_FIELD } from '@/app/api/workflow/_shared/constants';
import { stripWorkflowChoices } from '@/app/api/workflow/_shared/choices';
import { splitFieldRef } from '../../utils';

export type SpeechVariableSource = {
  nodeId: string;
  text: string;
  outputs?: Record<string, string>;
};

/**
 * 取出朗读可插入的上游正文。
 * 开始变量看运行区输入；大模型/确认看已完成产出，并去掉选项 JSON。
 */
export function resolveSpeechVariableText(
  optionValue: string,
  startNodeId: string | null,
  inputs: Record<string, string>,
  entries: readonly SpeechVariableSource[],
): string {
  const { sourceNodeId, sourceField } = splitFieldRef(optionValue);
  if (!sourceNodeId || !sourceField) return '';

  if (startNodeId && sourceNodeId === startNodeId) {
    return inputs[sourceField] ?? '';
  }

  const entry = entries.find((item) => item.nodeId === sourceNodeId);
  if (!entry) return '';

  const raw =
    sourceField === LLM_OUTPUT_FIELD
      ? entry.text || entry.outputs?.[LLM_OUTPUT_FIELD] || ''
      : (entry.outputs?.[sourceField] ?? '');
  return sourceField === LLM_OUTPUT_FIELD ? stripWorkflowChoices(raw) : raw;
}
