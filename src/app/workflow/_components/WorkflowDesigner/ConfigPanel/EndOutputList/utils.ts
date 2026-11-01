import type { EndFormOutput } from '../utils';

/** 新的一组从 output1 起取名，跳过已经占用的名字。 */
export function nextOutputName(items: readonly { name: string }[]): string {
  const used = new Set(items.map((item) => item.name.trim()));
  let index = 1;
  while (used.has(`output${index}`)) index += 1;
  return `output${index}`;
}

/** 改某一组的输出名或来源，其余组保持原样。 */
export function replaceEndOutput(
  items: readonly EndFormOutput[],
  index: number,
  patch: Partial<EndFormOutput>,
): EndFormOutput[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
}
