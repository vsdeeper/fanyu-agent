import 'server-only';

import { parseProviderConfigs } from '@/lib/model/settings';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { voiceErrorResponse } from './http';
import { createVoiceSchema, parseDraftQuery } from './parse-request';
import { createSpeechVoice, listVoices } from './service';

/** 音色列表。不接收工作流 id。 */
export function handleListVoices(req: Request): Response {
  const draft = parseDraftQuery(new URL(req.url).searchParams.get('draft'));
  return jsonOk(listVoices(draft));
}

/** 用参考音频复刻一条音色，名称由服务端分配。 */
export async function handleCreateVoice(req: Request): Promise<Response> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  }
  const parsed = createVoiceSchema.safeParse(json);
  if (!parsed.success) return jsonFail(ApiErrorCode.INVALID_PARAMS, '请求体无效', 400);
  const configs = parseProviderConfigs(parsed.data.providerConfigs);
  if (!configs.ok) return jsonFail(ApiErrorCode.INVALID_PARAMS, configs.message, 400);
  try {
    const voice = await createSpeechVoice({
      provider: parsed.data.provider,
      modelId: parsed.data.modelId,
      audio: parsed.data.audio,
      providerConfigs: configs.providerConfigs,
    });
    return jsonOk(voice);
  } catch (err) {
    return voiceErrorResponse(err);
  }
}
