import 'server-only';

import { jsonOk } from '@/lib/server/api-response';
import { readLocalConfig } from '@/lib/server/local-config';

/** 回填应用配置弹窗里的数据目录和云盘备份。 */
export function handleGetAppConfig(): Response {
  return jsonOk(readLocalConfig());
}
