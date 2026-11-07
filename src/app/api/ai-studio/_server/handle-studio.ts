import 'server-only';

import { AI_STUDIO_NOT_FOUND_MESSAGE } from '@/app/api/ai-studio/_shared/constants';
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/app/api/workflow/_shared/constants';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { AiStudioNotFoundError, deleteStudio, getStudio } from './studios';

/** GET /api/ai-studio/[id] */
export function handleGetStudio(id: string): Response {
  try {
    const studio = getStudio(id);
    if (!studio)
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    return jsonOk(studio);
  } catch (err) {
    console.error('[ai-studio] get failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}

/** DELETE /api/ai-studio/[id]：删除后绑定解除。 */
export function handleDeleteStudio(id: string): Response {
  try {
    deleteStudio(id);
    return jsonOk(null);
  } catch (err) {
    if (err instanceof AiStudioNotFoundError) {
      return jsonFail(ApiErrorCode.AI_STUDIO_NOT_FOUND, AI_STUDIO_NOT_FOUND_MESSAGE, 404);
    }
    console.error('[ai-studio] delete failed', err);
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, SERVICE_UNAVAILABLE_MESSAGE, 500);
  }
}
