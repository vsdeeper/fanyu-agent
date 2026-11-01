import type { ConditionOperator } from '@/app/api/workflow/_shared/types';

export const OPERATOR_OPTIONS: { value: ConditionOperator; label: string }[] = [
  { value: 'eq', label: '等于' },
  { value: 'contains', label: '包含' },
  { value: 'empty', label: '为空' },
  { value: 'notEmpty', label: '不为空' },
];

export const USE_LOCATION_LABEL = '使用定位';

export const WEB_SEARCH_LABEL = '开启联网';

export const USE_LOCATION_HINT =
  '开启后，仅当本次运行已获得城市或地区时才会带上位置。未授权、超时或没有城市时不会生效。';
