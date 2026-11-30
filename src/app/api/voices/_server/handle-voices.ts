import 'server-only';

import { parseProviderConfigs } from '@/lib/model/settings';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { voiceErrorResponse } from './http';
import { createVoiceSchema, parseDraftQuery, parseWorkflowQuery } from './parse-request';
import { createSpeechVoice, listVoices } from './service';

/** 音色列表。workflow 是当前正在编辑的工作流，它画布上还没保存的选择也算进去。 */
export function handleListVoices(req: Request): Response {
  const url = new URL(req.url);
  const draft = parseDraftQuery(url.searchParams.get('draft'));
  const workflowId = parseWorkflowQuery(url.searchParams.get('workflow'));
  return jsonOk(listVoices(draft, workflowId));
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
