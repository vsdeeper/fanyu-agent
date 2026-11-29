import {
  LLM_OUTPUT_FIELD,
  VOICE_READ_AUDIO_FIELD,
  VOICE_READ_AUDIO_LABEL,
  VOICE_READ_VOICE_FIELD,
  VOICE_READ_VOICE_LABEL,
  WORKFLOW_CHOICES_SOURCE_FIELD,
  WORKFLOW_SOURCES_FIELD,
} from './constants';
import { stripWorkflowChoices } from './choices';
import type { NodeOutputMap } from './types';

/** 大模型和确认节点的 text 字段在提示词里写成「文本」。 */
export const TEXT_FIELD_LABEL = '文本';

const TEMPLATE_PATTERN = /\{\{\s*([^{}\n]+?)\s*\}\}/g;

type NamedNode = { id: string; data: { title: string } };

/**
 * 把下拉里的「节点标题 / 字段」收成提示词占位。
 * 例如「选题调研 / 文本」变成 `{{选题调研.文本}}`。
 */
export function promptVariableToken(label: string): string {
  const index = label.indexOf(' / ');
  if (index <= 0) return `{{${label}}}`;
  return `{{${label.slice(0, index)}.${label.slice(index + 3)}}}`;
}

type PromptPresetName = { id: string; label: string };
type PromptVariableName = { value: string; label: string };

/**
 * 编辑时把占位显示成中文名。
 * 节点 id、预设 id 都换成标题或预设名，保存的仍是 id。
 */
export function displayPromptTokens(
  text: string,
  presets: readonly PromptPresetName[],
  variables: readonly PromptVariableName[],
): string {
  let next = text;
  for (const preset of presets) {
    next = next.replaceAll(`{{${preset.id}}}`, `{{${preset.label}}}`);
  }
  for (const variable of variables) {
    next = next.replaceAll(`{{${variable.value}}}`, promptVariableToken(variable.label));
  }
  return next;
}

/** 把编辑框里的中文占位收回 id，供保存和运行。较长的名称先替换，避免短名截断长名。 */
export function storePromptTokens(
  text: string,
  presets: readonly PromptPresetName[],
  variables: readonly PromptVariableName[],
): string {
  let next = text;
  const presetNames = [...presets].sort((a, b) => b.label.length - a.label.length);
  for (const preset of presetNames) {
    next = next.replaceAll(`{{${preset.label}}}`, `{{${preset.id}}}`);
  }
  const variableNames = [...variables].sort((a, b) => b.label.length - a.label.length);
  for (const variable of variableNames) {
    next = next.replaceAll(promptVariableToken(variable.label), `{{${variable.value}}}`);
  }
  return next;
}

function resolveNodeKey(key: string, nodes?: readonly NamedNode[]): string {
  if (!nodes) return key;
  if (nodes.some((node) => node.id === key)) return key;
  const titled = nodes.find((node) => node.data.title === key);
  return titled?.id ?? key;
}

/**
 * 把提示词里的 `{{节点.字段}}` 换成已完成节点的输出。
 * 节点可以写 id，也可以写标题；text 字段可以写成「文本」。
 * 引用尚未执行或不存在的字段时换成空字符串。没有点号的占位原样留下。
 */
export function interpolateTemplate(
  template: string,
  outputs: NodeOutputMap,
  nodes?: readonly NamedNode[],
): string {
  return template.replace(TEMPLATE_PATTERN, (match, inner: string) => {
    const dot = inner.lastIndexOf('.');
    if (dot <= 0) return match;
    const nodeKey = inner.slice(0, dot).trim();
    const fieldKey = inner.slice(dot + 1).trim();
    if (!nodeKey || !fieldKey) return match;
    const field =
      fieldKey === TEXT_FIELD_LABEL
        ? LLM_OUTPUT_FIELD
        : fieldKey === VOICE_READ_AUDIO_LABEL
          ? VOICE_READ_AUDIO_FIELD
          : fieldKey === VOICE_READ_VOICE_LABEL
            ? VOICE_READ_VOICE_FIELD
            : fieldKey;
    const nodeId = resolveNodeKey(nodeKey, nodes);
    const value = outputs[nodeId]?.[field] ?? '';
    if (field === WORKFLOW_CHOICES_SOURCE_FIELD || field === WORKFLOW_SOURCES_FIELD) return '';
    return field === LLM_OUTPUT_FIELD ? stripWorkflowChoices(value) : value;
  });
}
