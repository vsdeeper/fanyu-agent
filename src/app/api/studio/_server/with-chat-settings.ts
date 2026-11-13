import 'server-only';

import type { ModelRuntimeSettings } from '@/lib/model/types';
import { parseModelRuntimeSettings } from '@/lib/model/settings';
import { runWithModelSettings } from '@/lib/model/server/request-settings';
import { ApiErrorCode, jsonFail } from '@/lib/server/api-response';

export type BodyWithSettings<T> = {
  settings: ModelRuntimeSettings;
  body: T;
};

/**
 * 从请求 JSON 取出顶层 settings，剩余字段原样返回供后续 parse。
 */
export function splitChatSettings(
  json: unknown,
): { ok: true; settings: ModelRuntimeSettings; rest: unknown } | { ok: false; message: string } {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    return { ok: false, message: '请求体无效' };
  }
  const record = json as Record<string, unknown>;
  const parsed = parseModelRuntimeSettings(record.settings);
  if (!parsed.ok) {
    return { ok: false, message: parsed.message };
  }
  const rest = Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'settings'));
  return { ok: true, settings: parsed.settings, rest };
}

/** settings 校验失败时的统一 400 信封 */
export function settingsFailResponse(message: string): Response {
  return jsonFail(ApiErrorCode.INVALID_PARAMS, message, 400);
}

/** 在模型运行配置的 ALS 内执行。 */
export function withModelSettings<T>(settings: ModelRuntimeSettings, fn: () => T): T {
  return runWithModelSettings(settings, fn);
}
