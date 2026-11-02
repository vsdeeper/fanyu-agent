import { VARIABLE_NAME_PATTERN } from '@/app/api/workflow/_shared/constants';
import type { StartVariable } from '@/app/api/workflow/_shared/types';
import { VARIABLE_NAME_INVALID_MESSAGE } from './constants';

/** 新变量从 field1 起取名，跳过已经占用的名字。 */
export function nextVariableName(items: readonly { name: string }[]): string {
  const used = new Set(items.map((item) => item.name.trim()));
  let index = 1;
  while (used.has(`field${index}`)) index += 1;
  return `field${index}`;
}

/** 改某一行的变量名或是否必填，其余行保持原样。 */
export function replaceStartVariable(
  items: readonly StartVariable[],
  index: number,
  patch: Partial<StartVariable>,
): StartVariable[] {
  return items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item));
}

/** 任一变量名不符合命名规则时返回提示，全部合法时返回 null。 */
export function findStartVariableNameIssue(
  items: readonly { name?: unknown }[] | undefined,
): string | null {
  for (const item of items ?? []) {
    const raw = item?.name;
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (!VARIABLE_NAME_PATTERN.test(name)) return VARIABLE_NAME_INVALID_MESSAGE;
  }
  return null;
}
