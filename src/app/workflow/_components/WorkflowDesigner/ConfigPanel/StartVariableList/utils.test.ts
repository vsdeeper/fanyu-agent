import { describe, expect, it } from 'vitest';
import { findStartVariableNameIssue, nextVariableName, replaceStartVariable } from './utils';

describe('nextVariableName', () => {
  it('从 field1 起跳过已经占用的名字', () => {
    expect(nextVariableName([])).toBe('field1');
    expect(nextVariableName([{ name: 'field2' }])).toBe('field1');
    expect(nextVariableName([{ name: ' field1 ' }, { name: 'field2' }])).toBe('field3');
  });
});

describe('replaceStartVariable', () => {
  const items = [
    { name: 'input', required: true },
    { name: 'field2', required: false },
  ];

  it('只改指定一行的变量名', () => {
    expect(replaceStartVariable(items, 1, { name: 'topic' })[1]?.name).toBe('topic');
    expect(replaceStartVariable(items, 1, { name: 'topic' })[0]).toEqual(items[0]);
  });
});

describe('findStartVariableNameIssue', () => {
  it('空名字或非法字符返回提示', () => {
    expect(findStartVariableNameIssue([{ name: '' }])).toBe('字母或下划线开头');
    expect(findStartVariableNameIssue([{ name: '1input' }])).toBe('字母或下划线开头');
  });

  it('合法名字返回 null', () => {
    expect(findStartVariableNameIssue([{ name: 'input' }, { name: '_field2' }])).toBeNull();
  });
});
