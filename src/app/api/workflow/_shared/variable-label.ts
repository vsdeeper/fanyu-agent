import type { StartVariable } from './types';

/** 给人看的字段名：正常即变量名；name 异常缺失时回退 key 兜底。 */
export function getStartVariableLabel(variable: Pick<StartVariable, 'key' | 'name'>): string {
  return variable.name?.trim() || variable.key;
}
