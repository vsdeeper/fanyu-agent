import 'server-only';

import {
  SPEECH_RATE_LIMIT_MESSAGE,
  SPEECH_UPSTREAM_MESSAGE,
} from '@/app/api/voices/_shared/constants';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';
import { VoiceSampleError } from './sample';
import { VoiceNameConflictError, VoiceNotFoundError, VoiceRequestError } from './service';

/** 把音色操作的错误收成统一信封。供应商原文不返回给浏览器。 */
export function voiceErrorResponse(err: unknown): Response {
  if (err instanceof VoiceSampleError || err instanceof VoiceRequestError) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, err.message, 400);
  }
  if (err instanceof VoiceNotFoundError) {
    return jsonFail(ApiErrorCode.VOICE_NOT_FOUND, err.message, 404);
  }
  if (err instanceof VoiceNameConflictError) {
    return jsonFail(ApiErrorCode.VOICE_NAME_CONFLICT, err.message, 409);
  }
  if (err instanceof Error && err.message === SPEECH_RATE_LIMIT_MESSAGE) {
    return jsonFail(ApiErrorCode.SPEECH_UPSTREAM, SPEECH_RATE_LIMIT_MESSAGE, 429);
  }
  if (err instanceof Error && err.message === SPEECH_UPSTREAM_MESSAGE) {
    return jsonFail(ApiErrorCode.SPEECH_UPSTREAM, SPEECH_UPSTREAM_MESSAGE, 502);
  }
  console.error('[voices]', err);
  return jsonFail(ApiErrorCode.SPEECH_UPSTREAM, SPEECH_UPSTREAM_MESSAGE, 502);
}
