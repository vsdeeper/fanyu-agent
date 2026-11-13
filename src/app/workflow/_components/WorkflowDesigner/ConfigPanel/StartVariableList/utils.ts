import {
  DUPLICATE_VARIABLE_KEY_MESSAGE,
  VARIABLE_KEY_INVALID_MESSAGE,
  VARIABLE_NAME_PATTERN,
  VARIABLE_NAME_REQUIRED_MESSAGE,
} from '@/app/api/workflow/_shared/constants';
import type { StartVariable } from '@/app/api/workflow/_shared/types';

/** 新变量从 field1 起取 key，跳过已经占用的 key。 */
export function nextVariableKey(items: readonly { key: string }[]): string {
  const used = new Set(items.map((item) => item.key.trim()));
  let index = 1;
  while (used.has(`field${index}`)) index += 1;
  return `field${index}`;
}

/** 改某一行的字段，其余行保持原样。 */
export function replaceStartVariable(
  items: readonly StartVariable[],
  index: number,
  patch: Partial<StartVariable>,
): StartVariable[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
}

/** 任一变量 Key 不符合命名规则或彼此重复时返回提示，全部合法时返回 null。 */
export function findStartVariableKeyIssue(
  items: readonly { key?: unknown }[] | undefined,
): string | null {
  const seen = new Set<string>();
  for (const item of items ?? []) {
    const raw = item?.key;
    const key = typeof raw === 'string' ? raw.trim() : '';
    if (!VARIABLE_NAME_PATTERN.test(key)) return VARIABLE_KEY_INVALID_MESSAGE;
    if (seen.has(key)) return DUPLICATE_VARIABLE_KEY_MESSAGE;
    seen.add(key);
  }
  return null;
}

/** 任一变量名留空时返回提示，全部已填时返回 null。 */
export function findStartVariableNameIssue(
  items: readonly { name?: unknown }[] | undefined,
): string | null {
  for (const item of items ?? []) {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    if (!name) return VARIABLE_NAME_REQUIRED_MESSAGE;
  }
  return null;
}
