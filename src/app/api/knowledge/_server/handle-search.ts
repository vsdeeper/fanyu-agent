import 'server-only';

import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { searchEngine } from './client';
import { parseSearchRequest } from './parse-request';
import { knowledgeFailure } from './respond';

/** POST /api/knowledge/search：语义加关键词混合检索。 */
export async function handleSearch(req: Request): Promise<Response> {
  let body: ReturnType<typeof parseSearchRequest>;
  try {
    body = parseSearchRequest(await req.json());
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请输入检索词', 400);
  }
  try {
    return jsonOk({ hits: await searchEngine(body.query, body.topK) });
  } catch (err) {
    return knowledgeFailure(err, 'search');
  }
}
