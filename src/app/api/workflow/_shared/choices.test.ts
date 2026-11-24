import { describe, expect, it } from 'vitest';
import { composeChoiceText, parseWorkflowChoices, stripWorkflowChoices } from './choices';

describe('parseWorkflowChoices', () => {
  it('解析 json 围栏里的选项', () => {
    const text = [
      '简报',
      '```json',
      '{"options":[{"id":"1","title":"讲法","detail":"先讲清楚"}]}',
      '```',
    ].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '讲法', summary: '', detail: '先讲清楚' },
    ]);
  });

  it('没有围栏时从 options 对象解析', () => {
    const text = '前文 {"options":[{"id":"a","title":"题","detail":"详"}]}';
    expect(parseWorkflowChoices(text)).toEqual([
      { id: 'a', title: '题', summary: '', detail: '详' },
    ]);
  });

  it('解析 summary，缺失该字段时得到空串且选项保留', () => {
    const withSummary =
      '```json\n{"options":[{"id":"1","title":"题","summary":"要点","detail":"详"}]}\n```';
    expect(parseWorkflowChoices(withSummary)).toEqual([
      { id: '1', title: '题', summary: '要点', detail: '详' },
    ]);

    const withoutSummary = '```json\n{"options":[{"id":"1","title":"题","detail":"详"}]}\n```';
    expect(parseWorkflowChoices(withoutSummary)).toEqual([
      { id: '1', title: '题', summary: '', detail: '详' },
    ]);
  });

  it('空列表和缺字段都没有可选项', () => {
    expect(parseWorkflowChoices('```json\n{"options":[]}\n```')).toEqual([]);
    expect(
      parseWorkflowChoices('```json\n{"options":[{"id":"1","title":"只有标题"}]}\n```'),
    ).toEqual([]);
    expect(parseWorkflowChoices('只有正文')).toEqual([]);
  });

  it('数字 id 收成字符串，缺 detail 的相邻项丢掉', () => {
    const text =
      '```json\n{"options":[{"id":1,"title":"甲","detail":"详"},{"id":"2","title":"乙"}]}\n```';
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '甲', summary: '', detail: '详' },
    ]);
  });

  it('容错字符串值里未转义的半角引号', () => {
    const text = [
      '```json',
      '{"options":[{"id":"1","title":"关于"情感"的分账表","summary":"要点","detail":"详"}]}',
      '```',
    ].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '关于"情感"的分账表', summary: '要点', detail: '详' },
    ]);
  });

  it('引号后紧跟逗号时仍解析该项和相邻项', () => {
    const text = [
      '```json',
      '{"options":[{"id":"1","title":"甲","summary":"他说"可以",再看","detail":"全文"},{"id":"2","title":"乙","summary":"正常","detail":"内容"}]}',
      '```',
    ].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '甲', summary: '他说"可以",再看', detail: '全文' },
      { id: '2', title: '乙', summary: '正常', detail: '内容' },
    ]);
  });

  it('值里的冒号不会被当成字符串结束', () => {
    const text = [
      '```json',
      '{"options":[{"id":"1","title":"题","summary":"短","detail":"比例"情感":30%"}]}',
      '```',
    ].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '题', summary: '短', detail: '比例"情感":30%' },
    ]);
  });

  it('后面修不出合法项时仍用前面的选项，坏围栏仍从正文去掉', () => {
    const first = '{"options":[{"id":"1","title":"好的","detail":"完整说明"}]}';
    const second = '{"options":[{"id":"2","title":"关于"情感"的表"}]}';
    const text = ['正文', '```json', first, '```', '```json', second, '```'].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '好的', summary: '', detail: '完整说明' },
    ]);
    expect(stripWorkflowChoices(text)).toBe('正文');
  });

  it('末尾合法空列表不退回更早的示例', () => {
    const text = [
      '```json',
      '{"options":[{"id":"1","title":"示例","detail":"不要用"}]}',
      '```',
      '```json',
      '{"options":[]}',
      '```',
    ].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([]);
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
    expect(parseWorkflowChoices(text)).toEqual([
      { id: '1', title: '题', summary: '', detail: '详' },
    ]);
  });

  it('没有选项时保持原文', () => {
    expect(stripWorkflowChoices('只有正文')).toBe('只有正文');
  });

  it('解析失败但围栏里有 options 时仍从展示正文删掉', () => {
    const text = ['正文', '```json', '{"options":[{"id":"1","title":"关于"情感"', '```'].join('\n');
    expect(parseWorkflowChoices(text)).toEqual([]);
    expect(stripWorkflowChoices(text)).toBe('正文');
  });

  it('未闭合到文末的选项围栏也删掉', () => {
    const text = '正文\n```json\n{"options":[{"id":"1"';
    expect(parseWorkflowChoices(text)).toEqual([]);
    expect(stripWorkflowChoices(text)).toBe('正文');
  });

  it('不含选项的代码块保留', () => {
    const text = '正文\n```js\nconst n = 1\n```';
    expect(stripWorkflowChoices(text)).toBe(text);
  });

  it('不是选项块的 options 字段保留', () => {
    const text = '正文\n```json\n{"options":{"enabled":true}}\n```';
    expect(stripWorkflowChoices(text)).toBe(text);
  });

  it('未闭合围栏后的正文不因出现 options 被删掉', () => {
    const text = '```json\n这是正文，后文提到 "options" 这个词';
    expect(stripWorkflowChoices(text)).toBe(text);
  });

  it('多行排版的选项 JSON 从正文去掉', () => {
    const text = [
      '调研正文',
      '```json',
      '{',
      '  "options": [',
      '    {',
      '      "id": "a",',
      '      "title": "题",',
      '      "detail": "详"',
      '    }',
      '  ]',
      '}',
      '```',
    ].join('\n');
    expect(stripWorkflowChoices(text)).toBe('调研正文');
    expect(parseWorkflowChoices(text)).toEqual([
      { id: 'a', title: '题', summary: '', detail: '详' },
    ]);
  });
});

describe('composeChoiceText', () => {
  it('用标题和说明拼成下游正文', () => {
    expect(composeChoiceText({ title: '讲法', detail: '先讲清楚' })).toBe('讲法\n\n先讲清楚');
  });
});
