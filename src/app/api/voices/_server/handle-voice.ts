import 'server-only';

import { isSpeechSampleRate } from '@/app/api/voices/_shared/speech-settings';
import { parseProviderConfigs } from '@/lib/model/settings';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { voiceErrorResponse } from './http';
import {
  auditionVoiceSchema,
  deleteVoiceSchema,
  previewVoiceSchema,
  renameVoiceSchema,
} from './parse-request';
import {
  auditionSpeechVoice,
  previewSpeechVoice,
  removeSpeechVoice,
  renameSpeechVoice,
} from './service';

/** 改显示名。不请求供应商。 */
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
    const voice = renameSpeechVoice(id, parsed.data.name);
    return jsonOk(voice);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}

/** 删除音色。供应商删除成功后才删本地。 */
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
    await removeSpeechVoice(id, configs.providerConfigs);
    return jsonOk({ id });
  } catch (err) {
    return voiceErrorResponse(err);
  }
}

/** 按当前参数合成一句试听，直接返回 WAV，不落成音色库试听。 */
export async function handleAuditionVoice(req: Request, id: string): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const parsed = auditionVoiceSchema.safeParse(json);
  if (!parsed.success) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  if (!isSpeechSampleRate(parsed.data.sampleRate)) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const configs = parseProviderConfigs(parsed.data.providerConfigs);
  if (!configs.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400);
  try {
    const bytes = await auditionSpeechVoice(id, {
      providerConfigs: configs.providerConfigs,
      rate: parsed.data.rate,
      volume: parsed.data.volume,
      pitch: parsed.data.pitch,
      style: parsed.data.style,
      bassBoost: parsed.data.bassBoost,
      sampleRate: parsed.data.sampleRate,
    });
    return jsonOk({ audio: Buffer.from(bytes).toString('base64') });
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
