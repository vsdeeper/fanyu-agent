import 'server-only';

import { getChatDir, isChatDirLocked } from '@/lib/db/client';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { chatDirNeedsRestart, writeLocalConfig } from '@/lib/server/local-config';

import type { AppLocalConfig } from '../_shared/types';

function readField(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('\n') || trimmed.includes('\r')) return null;
  return trimmed;
}

/** 保存本机目录。会话目录若已被当前进程使用，只落盘并要求重启。 */
export async function handlePutAppConfig(req: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '无效 JSON', 400);
  }

  if (!body || typeof body !== 'object') {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '参数无效', 400);
  }

  const record = body as Record<string, unknown>;
  const chatStoreDir = readField(record.chatStoreDir);
  const chatSyncRemoteDir = readField(record.chatSyncRemoteDir);
  if (!chatStoreDir) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请填写会话目录', 400);
  }
  if (!chatSyncRemoteDir) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请填写云盘备份目录', 400);
  }

  const config: AppLocalConfig = { chatStoreDir, chatSyncRemoteDir };
  const lockedDir = isChatDirLocked() ? getChatDir() : undefined;
  const restartRequired = chatDirNeedsRestart(lockedDir, chatStoreDir);

  try {
    writeLocalConfig(config);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, '服务暂时不可用，请稍后重试', 500);
  }

  return jsonOk({ ...config, restartRequired });
}
