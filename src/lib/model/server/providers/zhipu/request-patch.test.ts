import { describe, expect, it } from 'vitest';

import { patchZhipuRequestBody, type ZhipuRequestBody } from './request-patch';

describe('patchZhipuRequestBody 剥离 OpenAI 残留', () => {
  it('删除 store 与 include 并返回 true', () => {
    const body: ZhipuRequestBody = {
      store: false,
      include: ['reasoning.encrypted_content'],
    };

    expect(patchZhipuRequestBody(body)).toBe(true);
    expect(body).toEqual({});
  });

  it('对象上有 store 或 include 就删除', () => {
    const withStore: ZhipuRequestBody = { store: undefined };
    expect(patchZhipuRequestBody(withStore)).toBe(true);
    expect(withStore).toEqual({});

    const withInclude: ZhipuRequestBody = { include: ['reasoning.encrypted_content'] };
    expect(patchZhipuRequestBody(withInclude)).toBe(true);
    expect(withInclude).toEqual({});
  });

  it('没有 store 和 include 时返回 false', () => {
    const body: ZhipuRequestBody = {};

    expect(patchZhipuRequestBody(body)).toBe(false);
    expect(body).toEqual({});
  });
});
