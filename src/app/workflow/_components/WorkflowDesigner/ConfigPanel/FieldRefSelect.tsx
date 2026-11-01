import { Select } from 'antd';
import { joinFieldRef, splitFieldRef, type UpstreamOption } from '../utils';
import type { FieldRefValue } from './utils';

type FieldRefSelectProps = {
  id?: string;
  value?: FieldRefValue;
  onChange?: (value: FieldRefValue) => void;
  options: UpstreamOption[];
};

/** 一个选择框编辑节点上的来源节点和字段。 */
export default function FieldRefSelect({ id, value, onChange, options }: FieldRefSelectProps) {
  const joined = joinFieldRef(value?.sourceNodeId ?? '', value?.sourceField ?? '');
  return (
    <Select
      id={id}
      placeholder="上游字段"
      value={joined || undefined}
      options={options}
      onChange={(next: string) => onChange?.(splitFieldRef(next))}
    />
  );
}
