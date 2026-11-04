import 'server-only';

import { getDataDir, isDataDirLocked } from '@/lib/db/client';
import { ApiErrorCode, jsonFail, jsonOk } from '@/lib/server/api-response';
import { dataDirNeedsRestart, writeLocalConfig } from '@/lib/server/local-config';

import type { AppLocalConfig } from '../_shared/types';

function readField(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('\n') || trimmed.includes('\r')) return null;
  return trimmed;
}

/** 保存本机目录。数据目录若已被当前进程使用，只落盘并要求重启。 */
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
  const dataDir = readField(record.dataDir);
  const remoteDataDir = readField(record.remoteDataDir);
  if (!dataDir) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请填写数据目录', 400);
  }
  if (!remoteDataDir) {
    return jsonFail(ApiErrorCode.INVALID_PARAMS, '请填写云盘备份目录', 400);
  }

  const config: AppLocalConfig = { dataDir, remoteDataDir };
  const lockedDir = isDataDirLocked() ? getDataDir() : undefined;
  const restartRequired = dataDirNeedsRestart(lockedDir, dataDir);

  try {
    writeLocalConfig(config);
  } catch {
    return jsonFail(ApiErrorCode.INTERNAL_ERROR, '服务暂时不可用，请稍后重试', 500);
  }

  return jsonOk({ ...config, restartRequired });
}
