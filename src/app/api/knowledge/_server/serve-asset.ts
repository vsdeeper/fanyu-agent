import 'server-only';

import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';
import { fetchEngineAsset, KnowledgeEntryNotFoundError } from './client';
import { isValidKnowledgeId } from './parse-request';
import { knowledgeFailure } from './respond';

const FORWARDED_HEADERS = ['content-type', 'content-length', 'content-disposition'] as const;

/** GET /api/knowledge/[id]/assets/[assetId]：转发引擎里的附件文件。 */
export async function serveKnowledgeAsset(entryId: string, assetId: string): Promise<Response> {
  if (!isValidKnowledgeId(entryId) || !isValidKnowledgeId(assetId)) {
    return jsonFail(ApiErrorCode.KNOWLEDGE_ENTRY_NOT_FOUND, '附件不存在', 404);
  }
  try {
    const upstream = await fetchEngineAsset(entryId, assetId);
    const headers = new Headers({
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    for (const name of FORWARDED_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: 200, headers });
  } catch (err) {
    if (err instanceof KnowledgeEntryNotFoundError) {
      return jsonFail(ApiErrorCode.KNOWLEDGE_ENTRY_NOT_FOUND, '附件不存在', 404);
    }
    return knowledgeFailure(err, 'asset');
  }
}
