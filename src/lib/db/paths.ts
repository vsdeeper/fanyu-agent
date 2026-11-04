import path from 'path';

/**
 * 应用库路径：数据目录下的 `app.db`（默认 `data/app.db`），
 * 与 `chats/`、`studio/` 平级；存会话与工作室任务元数据。
 */
export function resolveAppDbPath(dataDir: string): string {
  return path.join(path.resolve(dataDir), 'app.db');
}
