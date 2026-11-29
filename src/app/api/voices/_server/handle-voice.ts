import 'server-only';

import { parseProviderConfigs } from '@/lib/model/settings';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { voiceErrorResponse } from './http';
import { deleteVoiceSchema, previewVoiceSchema, renameVoiceSchema } from './parse-request';
import { previewSpeechVoice, removeSpeechVoice, renameSpeechVoice } from './service';

/** 改显示名。使用中返回 409，且不请求供应商。 */
export async function handleRenameVoice(req: Request, id: string): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const parsed = renameVoiceSchema.safeParse(json);
  if (!parsed.success) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  try {
    const voice = renameSpeechVoice(id, parsed.data.name, parsed.data.draftVoiceIds ?? []);
    return jsonOk(voice);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}

/** 删除未使用的音色。供应商删除成功后才删本地。 */
export async function handleDeleteVoice(req: Request, id: string): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const parsed = deleteVoiceSchema.safeParse(json);
  if (!parsed.success) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  const configs = parseProviderConfigs(parsed.data.providerConfigs);
  if (!configs.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400);
  try {
    await removeSpeechVoice(id, configs.providerConfigs, parsed.data.draftVoiceIds ?? []);
    return jsonOk({ id });
  } catch (err) {
    return voiceErrorResponse(err);
  }
}

/** 试听。已有本地文件时不再合成。 */
export async function handlePreviewVoice(req: Request, id: string): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const parsed = previewVoiceSchema.safeParse(json);
  if (!parsed.success) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  const configs = parseProviderConfigs(parsed.data.providerConfigs);
  if (!configs.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400);
  try {
    const voice = await previewSpeechVoice(id, configs.providerConfigs);
    return jsonOk(voice);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}
