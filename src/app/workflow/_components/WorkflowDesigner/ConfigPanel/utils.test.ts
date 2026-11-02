import { describe, expect, it } from 'vitest';
import type { ConditionNodeData, EndNodeData } from '@/app/api/workflow/_shared/types';
import {
  appendPrompt,
  appendPromptBlock,
  fromConditionForm,
  fromEndForm,
  toConditionForm,
  toEndForm,
} from './utils';

describe('appendPrompt', () => {
  it('已有正文时补空格', () => {
    expect(appendPrompt('请回答', '{{start.input}}')).toBe('请回答 {{start.input}}');
  });

  it('空正文或已以空白结尾时直接拼接', () => {
    expect(appendPrompt('', '{{start.input}}')).toBe('{{start.input}}');
    expect(appendPrompt('请回答\n', '{{start.input}}')).toBe('请回答\n{{start.input}}');
  });
});

describe('appendPromptBlock', () => {
  const block = '只输出最终正文。';

  it('空正文时直接放入预设', () => {
    expect(appendPromptBlock('', block)).toEqual({ text: block, inserted: true });
    expect(appendPromptBlock('  \n', block)).toEqual({ text: block, inserted: true });
  });

  it('已有正文时隔一行接上', () => {
    expect(appendPromptBlock('使用中文简体回答。', block)).toEqual({
      text: `使用中文简体回答。\n\n${block}`,
      inserted: true,
    });
  });

  it('同一段已在正文里时不重复插入', () => {
    const current = `使用中文简体回答。\n\n${block}`;
    expect(appendPromptBlock(current, block)).toEqual({ text: current, inserted: false });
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
