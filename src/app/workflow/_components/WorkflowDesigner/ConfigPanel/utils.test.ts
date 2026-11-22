import { describe, expect, it } from 'vitest';
import type { ConditionNodeData, EndNodeData } from '@/app/api/workflow/_shared/types';
import { fromConditionForm, fromEndForm, insertPrompt, toConditionForm, toEndForm } from './utils';

describe('insertPrompt', () => {
  const token = '{{start.input}}';

  it('末尾已有正文时另起一行', () => {
    expect(insertPrompt('请回答', token, 3, 3).text).toBe(`请回答\n${token}`);
    expect(insertPrompt('请回答 ', '{{输出可选项}}', 4, 4).text).toBe('请回答\n{{输出可选项}}');
  });

  it('空正文直接插入，已换行则不再多空一行', () => {
    expect(insertPrompt('', token, 0, 0).text).toBe(token);
    expect(insertPrompt('请回答\n', token, 4, 4).text).toBe(`请回答\n${token}`);
    expect(insertPrompt('请回答\n\n', token, 5, 5).text).toBe(`请回答\n${token}`);
    expect(insertPrompt('请回答\n继续', token, 3, 3).text).toBe(`请回答\n${token}\n继续`);
  });

  it('插在后面正文之前时，占位单独成行', () => {
    expect(insertPrompt('请回答继续', token, 3, 3).text).toBe(`请回答\n${token}\n继续`);
    const text = '{{选题调研.文本}}\n输出可选标题和写作要点';
    const at = text.indexOf('输出');
    expect(insertPrompt(text, '{{选题调研.文本}}', at, at).text).toBe(
      '{{选题调研.文本}}\n{{选题调研.文本}}\n输出可选标题和写作要点',
    );
  });

  it('选区被替换，后面的正文仍另起一行', () => {
    expect(insertPrompt('请回答继续', token, 1, 3).text).toBe(`请\n${token}\n继续`);
  });

  it('光标落在新占位后面，连续插入接在上一处后面', () => {
    const first = insertPrompt('请回答', token, 3, 3);
    expect(first.caret).toBe(first.text.length);
    expect(insertPrompt(first.text, token, first.caret, first.caret).text).toBe(
      `请回答\n${token}\n${token}`,
    );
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
