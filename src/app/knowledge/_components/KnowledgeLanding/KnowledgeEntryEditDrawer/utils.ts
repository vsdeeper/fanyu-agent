import type { KnowledgeEntry } from '@/app/api/knowledge/_shared/types';
import type { KnowledgeEntryEditValues, KnowledgeEntryPatch } from './types';

/** 对比表单与原条目，只留下有变化的字段；标题按去掉首尾空白后比较 */
export function diffEntryPatch(
  entry: KnowledgeEntry,
  values: KnowledgeEntryEditValues,
): KnowledgeEntryPatch {
  const patch: KnowledgeEntryPatch = {};
  const title = values.title.trim();
  if (title !== entry.title) patch.title = title;
  if (values.content !== entry.content) patch.content = values.content;
  return patch;
}
