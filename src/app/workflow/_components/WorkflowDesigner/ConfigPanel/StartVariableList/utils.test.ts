import { describe, expect, it } from 'vitest';
import { DUPLICATE_VARIABLE_KEY_MESSAGE } from '@/app/api/workflow/_shared/constants';
import {
  findStartVariableKeyIssue,
  findStartVariableNameIssue,
  nextVariableKey,
  replaceStartVariable,
} from './utils';

describe('nextVariableKey', () => {
  it('从 field1 起跳过已经占用的 key', () => {
    expect(nextVariableKey([])).toBe('field1');
    expect(nextVariableKey([{ key: 'field2' }])).toBe('field1');
    expect(nextVariableKey([{ key: ' field1 ' }, { key: 'field2' }])).toBe('field3');
  });
});

describe('replaceStartVariable', () => {
  const items = [
    { key: 'input', name: '提示词', required: true },
    { key: 'field2', name: '变量2', required: false },
  ];

  it('只改指定一行的字段', () => {
    expect(replaceStartVariable(items, 1, { key: 'topic' })[1]?.key).toBe('topic');
    expect(replaceStartVariable(items, 1, { key: 'topic' })[0]).toEqual(items[0]);
  });
});

describe('findStartVariableKeyIssue', () => {
  it('空 key 或非法字符返回提示', () => {
    expect(findStartVariableKeyIssue([{ key: '' }])).toBe('字母或下划线开头');
    expect(findStartVariableKeyIssue([{ key: '1input' }])).toBe('字母或下划线开头');
  });

  it('合法 key 返回 null', () => {
    expect(findStartVariableKeyIssue([{ key: 'input' }, { key: '_field2' }])).toBeNull();
  });

  it('重复 key 返回提示', () => {
    expect(findStartVariableKeyIssue([{ key: 'input' }, { key: ' input ' }])).toBe(
      DUPLICATE_VARIABLE_KEY_MESSAGE,
    );
  });
});

describe('findStartVariableNameIssue', () => {
  it('变量名留空返回提示', () => {
    expect(findStartVariableNameIssue([{ name: '  ' }])).toBe('请填写变量名');
  });

  it('已填变量名返回 null', () => {
    expect(findStartVariableNameIssue([{ name: '提示词' }])).toBeNull();
  });
});
