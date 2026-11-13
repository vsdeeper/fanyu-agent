import 'server-only';

import { z } from 'zod';
import type { ModelRuntimeSettings } from '@/lib/model/types';
import { parseModelRuntimeSettings } from '@/lib/model/settings';
import {
  KNOWLEDGE_CONTENT_MAX_CHARS,
  KNOWLEDGE_PAGE_SIZE,
  KNOWLEDGE_PAGE_SIZE_MAX,
  KNOWLEDGE_QUERY_MAX_CHARS,
  KNOWLEDGE_SEARCH_TOP_K,
  KNOWLEDGE_TITLE_MAX_CHARS,
} from '../_shared/constants';

const idSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_-]+$/);

const createSchema = z.strictObject({
  chatId: idSchema,
  messageId: z.string().min(1).max(100),
  overwrite: z.boolean().optional(),
  settings: z.unknown().optional(),
});

const updateSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(KNOWLEDGE_TITLE_MAX_CHARS).optional(),
    content: z.string().max(KNOWLEDGE_CONTENT_MAX_CHARS).optional(),
  })
  .refine((value) => value.title !== undefined || value.content !== undefined);

const searchSchema = z.strictObject({
  query: z.string().trim().min(1).max(KNOWLEDGE_QUERY_MAX_CHARS),
  topK: z.number().int().min(1).max(50).default(KNOWLEDGE_SEARCH_TOP_K),
});

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(KNOWLEDGE_PAGE_SIZE_MAX)
    .default(KNOWLEDGE_PAGE_SIZE),
});

/**
 * POST /api/knowledge：要收藏的会话与消息，可带模型配置用于生成标题。
 * 模型配置缺失或无效时 settings 为 undefined，不影响添加，标题走规则。
 */
export function parseCreateRequest(value: unknown): {
  chatId: string;
  messageId: string;
  overwrite?: boolean;
  settings?: ModelRuntimeSettings;
} {
  const { settings, ...rest } = createSchema.parse(value);
  if (settings === undefined) return rest;
  const parsed = parseModelRuntimeSettings(settings);
  return parsed.ok ? { ...rest, settings: parsed.settings } : rest;
}

/** PATCH /api/knowledge/[id]：新标题和/或新正文，至少一项 */
export function parseUpdateRequest(value: unknown) {
  return updateSchema.parse(value);
}

/** POST /api/knowledge/search */
export function parseSearchRequest(value: unknown) {
  return searchSchema.parse(value);
}

/** GET /api/knowledge?page=&pageSize= */
export function parseListQuery(searchParams: URLSearchParams) {
  return listSchema.parse({
    page: searchParams.get('page') ?? undefined,
    pageSize: searchParams.get('pageSize') ?? undefined,
  });
}

/** 条目 id / 附件 id 是否合法；不合法直接按不存在处理 */
export function isValidKnowledgeId(value: string): boolean {
  return /^[A-Za-z0-9]{1,64}$/.test(value);
}
