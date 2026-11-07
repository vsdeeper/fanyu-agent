import { describe, expect, it } from 'vitest';
import {
  composeChoiceText,
  parseWorkflowChoices,
  stripWorkflowChoices,
  workflowChoicesMissing,
} from './choices';

describe('parseWorkflowChoices', () => {
  it('解析 json 围栏里的选项', () => {
    const text = [
      '简报',
      '```json',
      '{"options":[{"id":"1","title":"讲法","detail":"先讲清楚"}]}',
      '```',
    ].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([{ id: '1', title: '讲法', detail: '先讲清楚' }]);
  });

  it('没有围栏时从 options 对象解析', () => {
    const text = '前文 {"options":[{"id":"a","title":"题","detail":"详"}]}';
    expect(parseWorkflowChoices(text)).toEqual([{ id: 'a', title: '题', detail: '详' }]);
  });

  it('空列表和缺字段都没有可选项', () => {
    expect(parseWorkflowChoices('```json\n{"options":[]}\n```')).toEqual([]);
    expect(
      parseWorkflowChoices('```json\n{"options":[{"id":"1","title":"只有标题"}]}\n```'),
    ).toEqual([]);
    expect(parseWorkflowChoices('只有正文')).toEqual([]);
  });
});

describe('workflowChoicesMissing', () => {
  it('只有要求输出选项且正文里没有合法项时才补要', () => {
    const system = 'options 给出 3～5 项';
    expect(workflowChoicesMissing(system, '只有正文')).toBe(true);
    expect(
      workflowChoicesMissing(
        system,
        '```json\n{"options":[{"id":"1","title":"题","detail":"详"}]}\n```',
      ),
    ).toBe(false);
    expect(workflowChoicesMissing('普通写作', '只有正文')).toBe(false);
  });
});

describe('stripWorkflowChoices', () => {
  it('去掉选项 JSON，留下正文', () => {
    const text = [
      '调研正文',
      '```json',
      '{"options":[{"id":"1","title":"题","detail":"详"}]}',
      '```',
    ].join('\n');
    expect(stripWorkflowChoices(text)).toBe('调研正文');
    expect(parseWorkflowChoices(text)).toEqual([{ id: '1', title: '题', detail: '详' }]);
  });

  it('没有选项时保持原文', () => {
    expect(stripWorkflowChoices('只有正文')).toBe('只有正文');
  });
});

describe('composeChoiceText', () => {
  it('用标题和说明拼成下游正文', () => {
    expect(composeChoiceText({ title: '讲法', detail: '先讲清楚' })).toBe('讲法\n\n先讲清楚');
  });
});
