import { DEFAULT_END_OUTPUT_NAME } from '@/app/api/workflow/_shared/constants';
import type { EndFormOutput } from '../utils';

/** 新的一组默认叫「成果」。这个名字被占用时从成果2 继续，并跳过已有名字。 */
export function nextOutputName(items: readonly { name: string }[]): string {
  const used = new Set(items.map((item) => item.name.trim()));
  if (!used.has(DEFAULT_END_OUTPUT_NAME)) return DEFAULT_END_OUTPUT_NAME;
  let index = 2;
  while (used.has(`${DEFAULT_END_OUTPUT_NAME}${index}`)) index += 1;
  return `${DEFAULT_END_OUTPUT_NAME}${index}`;
}

/** 改某一组的输出名或来源，其余组保持原样。 */
export function replaceEndOutput(
  items: readonly EndFormOutput[],
  index: number,
  patch: Partial<EndFormOutput>,
): EndFormOutput[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
}
