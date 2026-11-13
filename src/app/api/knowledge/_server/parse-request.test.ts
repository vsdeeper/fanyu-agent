import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import type { ModelRuntimeSettings } from '@/lib/model/types';
import {
  KNOWLEDGE_PAGE_SIZE,
  KNOWLEDGE_SEARCH_TOP_K,
  KNOWLEDGE_TITLE_MAX_CHARS,
} from '../_shared/constants';
import {
  isValidKnowledgeId,
  parseCreateRequest,
  parseListQuery,
  parseSearchRequest,
  parseUpdateRequest,
} from './parse-request';

const SETTINGS: ModelRuntimeSettings = {
  providerConfigs: [
    { provider: 'deepseek', apiKey: 'k', baseUrl: 'https://example.test' },
    { provider: 'laozhang', apiKey: 'k', baseUrl: 'https://example.test' },
  ],
  chatProvider: 'deepseek',
  chatModels: { modelPro: 'm', modelLite: 'm', modelMini: 'm' },
  generateImage: {
    provider: 'laozhang',
    modelId: 'gpt-image-2.5-flare-vip',
    size: '2K',
    quality: 'xhigh',
  },
  editImage: {
    provider: 'laozhang',
    modelId: 'gpt-image-2.5-sunburst-vip',
    size: '2K',
    quality: 'xhigh',
  },
};

describe('parseCreateRequest', () => {
  it('解析会话、消息和覆盖标记', () => {
    expect(parseCreateRequest({ chatId: 'chat_1', messageId: 'msg-1', overwrite: true })).toEqual({
      chatId: 'chat_1',
      messageId: 'msg-1',
      overwrite: true,
    });
  });

  it('模型配置合法时带上，不合法时丢掉且不影响添加', () => {
    expect(parseCreateRequest({ chatId: 'chat1', messageId: 'msg1', settings: SETTINGS })).toEqual({
      chatId: 'chat1',
      messageId: 'msg1',
      settings: SETTINGS,
    });
    expect(
      parseCreateRequest({
        chatId: 'chat1',
        messageId: 'msg1',
        settings: { chatProvider: 'nope' },
      }),
    ).toEqual({ chatId: 'chat1', messageId: 'msg1' });
  });

  it('缺少会话或带上多余字段时拒绝', () => {
    expect(() => parseCreateRequest({ messageId: 'msg1' })).toThrow();
    expect(() => parseCreateRequest({ chatId: 'chat/1', messageId: 'msg1' })).toThrow();
    expect(() => parseCreateRequest({ chatId: 'chat1', messageId: 'msg1', extra: true })).toThrow();
  });
});

describe('parseUpdateRequest', () => {
  it('标题和正文至少要有一项', () => {
    expect(parseUpdateRequest({ title: '  宋代商业  ' })).toEqual({ title: '宋代商业' });
    expect(parseUpdateRequest({ content: '' })).toEqual({ content: '' });
    expect(parseUpdateRequest({ title: '标题', content: '正文' })).toEqual({
      title: '标题',
      content: '正文',
    });
  });

  it('空对象、空白标题或超长标题拒绝', () => {
    expect(() => parseUpdateRequest({})).toThrow();
    expect(() => parseUpdateRequest({ title: '   ' })).toThrow();
    expect(() =>
      parseUpdateRequest({ title: '题'.repeat(KNOWLEDGE_TITLE_MAX_CHARS + 1) }),
    ).toThrow();
  });
});

describe('parseSearchRequest', () => {
  it('检索词去空白，topK 缺省为默认值', () => {
    expect(parseSearchRequest({ query: '  宋代经济  ' })).toEqual({
      query: '宋代经济',
      topK: KNOWLEDGE_SEARCH_TOP_K,
    });
    expect(parseSearchRequest({ query: '宋代', topK: 5 })).toEqual({ query: '宋代', topK: 5 });
  });

  it('空检索词或 topK 越界时拒绝', () => {
    expect(() => parseSearchRequest({})).toThrow();
    expect(() => parseSearchRequest({ query: '   ' })).toThrow();
    expect(() => parseSearchRequest({ query: '宋代', topK: 0 })).toThrow();
    expect(() => parseSearchRequest({ query: '宋代', topK: 51 })).toThrow();
  });
});

describe('parseListQuery', () => {
  it('缺省页码与页大小，查询串里的数字能转成整数', () => {
    expect(parseListQuery(new URLSearchParams())).toEqual({
      page: 1,
      pageSize: KNOWLEDGE_PAGE_SIZE,
    });
    expect(parseListQuery(new URLSearchParams('page=2&pageSize=10'))).toEqual({
      page: 2,
      pageSize: 10,
    });
  });

  it('页码或页大小不合法时拒绝', () => {
    expect(() => parseListQuery(new URLSearchParams('page=0'))).toThrow();
    expect(() => parseListQuery(new URLSearchParams('pageSize=101'))).toThrow();
    expect(() => parseListQuery(new URLSearchParams('page=abc'))).toThrow();
  });
});

describe('isValidKnowledgeId', () => {
  it('只接受 1 到 64 位字母数字', () => {
    expect(isValidKnowledgeId('abc123')).toBe(true);
    expect(isValidKnowledgeId('a'.repeat(64))).toBe(true);
  });

  it('..、绝对路径和其它非法字符都不是合法 id', () => {
    expect(isValidKnowledgeId('..')).toBe(false);
    expect(isValidKnowledgeId('../secret')).toBe(false);
    expect(isValidKnowledgeId('/tmp/secret')).toBe(false);
    expect(isValidKnowledgeId('C:\\secret')).toBe(false);
    expect(isValidKnowledgeId('')).toBe(false);
    expect(isValidKnowledgeId('a'.repeat(65))).toBe(false);
    expect(isValidKnowledgeId('a_b')).toBe(false);
  });
});
