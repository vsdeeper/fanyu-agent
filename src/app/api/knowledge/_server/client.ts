import 'server-only';

import type {
  KnowledgeAssetKind,
  KnowledgeEntryList,
  KnowledgeEntrySummary,
  KnowledgeSearchHit,
  KnowledgeSource,
} from '../_shared/types';
import {
  KNOWLEDGE_ENGINE_TIMEOUT_MS,
  KNOWLEDGE_ENGINE_URL,
  KNOWLEDGE_ENGINE_WRITE_TIMEOUT_MS,
} from './constants';

/** 引擎连不上或超时 */
export class KnowledgeEngineUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('knowledge engine unavailable', { cause });
    this.name = 'KnowledgeEngineUnavailableError';
  }
}

/** 引擎返回 404 */
export class KnowledgeEntryNotFoundError extends Error {
  constructor() {
    super('knowledge entry not found');
    this.name = 'KnowledgeEntryNotFoundError';
  }
}

/** 引擎返回其他非 2xx；detail 是引擎的错误标识（如 entry_edited），只用于判断和日志，不给用户看 */
export class KnowledgeEngineError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(`knowledge engine ${status}: ${detail}`);
    this.name = 'KnowledgeEngineError';
    this.status = status;
    this.detail = detail;
  }
}

/** 取 FastAPI 错误体 {"detail": "..."} 里的字符串标识；不是这种格式时返回空串。 */
function parseEngineDetail(body: string): string {
  try {
    const parsed = JSON.parse(body) as { detail?: unknown };
    return typeof parsed.detail === 'string' ? parsed.detail : '';
  } catch {
    return '';
  }
}

/** 引擎返回的附件，不含访问地址 */
export type EngineAsset = {
  id: string;
  kind: KnowledgeAssetKind;
  fileName: string;
  mediaType: string;
  byteSize: number;
  description: string;
};

export type EngineEntry = KnowledgeEntrySummary & {
  content: string;
  sources: KnowledgeSource[];
  assets: EngineAsset[];
};

/** 新增条目时随 multipart 上传的附件 */
export type EngineUploadAsset = {
  kind: KnowledgeAssetKind;
  fileName: string;
  mediaType: string;
  description: string;
  bytes: Uint8Array;
};

export type EngineEntryInput = {
  title: string;
  content: string;
  question: string;
  sources: KnowledgeSource[];
  chatId: string;
  messageId: string;
  assets: EngineUploadAsset[];
  /** 条目在知识库里改过时，为真才覆盖 */
  overwrite?: boolean;
};

/** 请求引擎；网络失败抛 Unavailable，404 抛 NotFound，其他非 2xx 抛 KnowledgeEngineError。 */
async function engineFetch(
  path: string,
  init: RequestInit = {},
  timeoutMs = KNOWLEDGE_ENGINE_TIMEOUT_MS,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${KNOWLEDGE_ENGINE_URL}${path}`, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new KnowledgeEngineUnavailableError(err);
  }
  if (res.ok) return res;
  if (res.status === 404) throw new KnowledgeEntryNotFoundError();
  const body = await res.text().catch(() => '');
  throw new KnowledgeEngineError(res.status, parseEngineDetail(body));
}

async function engineJson<T>(path: string, init?: RequestInit, timeoutMs?: number): Promise<T> {
  const res = await engineFetch(path, init, timeoutMs);
  return (await res.json()) as T;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export function listEngineEntries(page: number, pageSize: number): Promise<KnowledgeEntryList> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return engineJson<KnowledgeEntryList>(`/entries?${query}`);
}

export function getEngineEntry(id: string): Promise<EngineEntry> {
  return engineJson<EngineEntry>(`/entries/${encodeURIComponent(id)}`);
}

/** 按 messageId 新增或更新条目；附件按 assets 顺序作为 files 字段上传。 */
export function createEngineEntry(
  input: EngineEntryInput,
): Promise<{ entry: EngineEntry; created: boolean }> {
  const { assets, ...rest } = input;
  const form = new FormData();
  form.set(
    'payload',
    JSON.stringify({
      ...rest,
      assets: assets.map(({ kind, fileName, mediaType, description }) => ({
        kind,
        fileName,
        mediaType,
        description,
      })),
    }),
  );
  for (const asset of assets) {
    form.append(
      'files',
      new Blob([new Uint8Array(asset.bytes)], { type: asset.mediaType }),
      asset.fileName,
    );
  }
  return engineJson(`/entries`, { method: 'POST', body: form }, KNOWLEDGE_ENGINE_WRITE_TIMEOUT_MS);
}

/** 改标题和/或正文；改正文时引擎要重新向量化，按写操作的超时等待。 */
export function updateEngineEntry(
  id: string,
  patch: { title?: string; content?: string },
): Promise<EngineEntry> {
  return engineJson<EngineEntry>(
    `/entries/${encodeURIComponent(id)}`,
    jsonInit('PATCH', patch),
    KNOWLEDGE_ENGINE_WRITE_TIMEOUT_MS,
  );
}

export async function deleteEngineEntry(id: string): Promise<void> {
  await engineFetch(`/entries/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function searchEngine(query: string, topK: number): Promise<KnowledgeSearchHit[]> {
  const body = await engineJson<{ hits: KnowledgeSearchHit[] }>(
    '/search',
    jsonInit('POST', { query, topK }),
  );
  return body.hits;
}

/** 原样取回附件响应，由调用方转发 body 与头。 */
export function fetchEngineAsset(entryId: string, assetId: string): Promise<Response> {
  return engineFetch(
    `/entries/${encodeURIComponent(entryId)}/assets/${encodeURIComponent(assetId)}`,
  );
}
