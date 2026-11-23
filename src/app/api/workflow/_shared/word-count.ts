import { stripWorkflowChoices } from './choices';

/** 结束节点的一项输出：字段名和来源节点。字数只看来源是否开启。 */
export type WordCountOutputSource = {
  name: string;
  sourceNodeId: string;
};

/** 统计正文「字数」：去掉空白后的字符数。汉字、字母、数字、标点各算 1。 */
export function countTextChars(text: string): number {
  return text.replace(/\s/g, '').length;
}

/**
 * 取出本次查看要统计的正文。
 * 大模型用自身正文，并去掉只给确认卡用的选项 JSON。
 * 结束节点只拼接已开启字数的来源字段，不含字段名。
 * 开关关闭或没有可展示正文时返回空字符串。
 */
export function wordCountText(input: {
  kind: string | undefined;
  nodeId: string;
  text: string;
  outputs?: Record<string, string>;
  /** 大模型节点是否开启字数统计。 */
  flags: Record<string, boolean>;
  /** 结束节点的输出字段及其来源。 */
  sources?: WordCountOutputSource[];
}): string {
  if (input.kind === 'llm') {
    if (input.flags[input.nodeId] !== true) return '';
    return stripWorkflowChoices(input.text);
  }
  if (input.kind !== 'end') return '';
  const parts: string[] = [];
  for (const source of input.sources ?? []) {
    if (input.flags[source.sourceNodeId] !== true) continue;
    const value = stripWorkflowChoices(input.outputs?.[source.name] ?? '');
    if (!value.trim()) continue;
    parts.push(value);
  }
  return parts.join('\n');
}

/** 有可展示正文时返回字数，否则不显示。 */
export function displayedWordCount(text: string): number | null {
  if (!text.trim()) return null;
  return countTextChars(text);
}
