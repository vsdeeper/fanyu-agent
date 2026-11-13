import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { readNodeOutputs, readStringRecord } from './json';

describe('readStringRecord', () => {
  it('读出字符串表，空串也保留', () => {
    expect(readStringRecord('{"a":"1","b":""}')).toEqual({ a: '1', b: '' });
    expect(readStringRecord('{}')).toEqual({});
  });

  it('不是对象，或值不是字符串时返回 null', () => {
    expect(readStringRecord('[]')).toBeNull();
    expect(readStringRecord('null')).toBeNull();
    expect(readStringRecord('1')).toBeNull();
    expect(readStringRecord('"hi"')).toBeNull();
    expect(readStringRecord('{')).toBeNull();
    expect(readStringRecord('{"a":1}')).toBeNull();
    expect(readStringRecord('{"a":null}')).toBeNull();
    expect(readStringRecord('{"a":{"b":"c"}}')).toBeNull();
  });
});

describe('readNodeOutputs', () => {
  it('按键顺序读出每个节点的字符串字段', () => {
    const raw = '{"start":{"input":"茶"},"llm":{"text":"正文","extra":""}}';
    const outputs = readNodeOutputs(raw);
    expect(outputs).toEqual({
      start: { input: '茶' },
      llm: { text: '正文', extra: '' },
    });
    expect(Object.keys(outputs ?? {})).toEqual(['start', 'llm']);
    expect(readNodeOutputs('{}')).toEqual({});
  });

  it('节点值或字段不是字符串表时返回 null', () => {
    expect(readNodeOutputs('[]')).toBeNull();
    expect(readNodeOutputs('null')).toBeNull();
    expect(readNodeOutputs('{')).toBeNull();
    expect(readNodeOutputs('{"n":[]}')).toBeNull();
    expect(readNodeOutputs('{"n":null}')).toBeNull();
    expect(readNodeOutputs('{"n":"x"}')).toBeNull();
    expect(readNodeOutputs('{"n":{"text":1}}')).toBeNull();
  });
});
