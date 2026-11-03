import { describe, expect, it } from 'vitest';
import type { ConditionNodeData, EndNodeData } from '@/app/api/workflow/_shared/types';
import { appendPrompt, fromConditionForm, fromEndForm, toConditionForm, toEndForm } from './utils';

describe('appendPrompt', () => {
  it('已有正文时另起一行', () => {
    expect(appendPrompt('请回答', '{{start.input}}')).toBe('请回答\n{{start.input}}');
    expect(appendPrompt('请回答 ', '{{输出可选项}}')).toBe('请回答\n{{输出可选项}}');
  });

  it('空正文直接插入，已换行则不再多空一行', () => {
    expect(appendPrompt('', '{{start.input}}')).toBe('{{start.input}}');
    expect(appendPrompt('请回答\n', '{{start.input}}')).toBe('请回答\n{{start.input}}');
    expect(appendPrompt('请回答\n\n', '{{start.input}}')).toBe('请回答\n{{start.input}}');
  });
});

describe('条件表单', () => {
  const data: ConditionNodeData = {
    kind: 'condition',
    title: '条件',
    cases: [
      {
        id: 'case_1',
        sourceNodeId: 'start',
        sourceField: 'input',
        operator: 'eq',
        value: '是',
      },
    ],
  };

  it('来回转换后分支编号和来源不变', () => {
    expect(fromConditionForm(toConditionForm(data), data)).toEqual(data);
  });
});

describe('结束表单', () => {
  const data: EndNodeData = {
    kind: 'end',
    title: '结束',
    outputs: [{ name: 'result', sourceNodeId: 'llm', sourceField: 'text' }],
  };

  it('来回转换后来源不变', () => {
    expect(fromEndForm(toEndForm(data), data)).toEqual(data);
  });
});
