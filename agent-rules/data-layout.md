---
description: 数据目录、库路径、云盘同步与 local-config.json
alwaysApply: false
paths:
  - 'src/lib/server/local-config.ts'
  - 'src/lib/db/**'
  - 'src/app/api/app-config/**'
  - 'src/components/AppLayout/ProviderSettings/**'
  - 'scripts/sync-data.mjs'
  - 'scripts/purge-workflow-run-assets.mjs'
  - 'scripts/local-config.mjs'
  - 'knowledge-engine/**'
---

# 存储路径

| 用途            | 路径规则                                                                                   | 默认                       |
| --------------- | ------------------------------------------------------------------------------------------ | -------------------------- |
| 数据目录        | `data/local-config.json` 的 `dataDir`                                                      | `./data`                   |
| 会话图片 / 文档 | 数据目录下 `chats/images/`、`chats/docs/`                                                  | `./data/chats/`            |
| 应用库          | 数据目录下的 `app.db`（WAL）                                                               | `./data/app.db`            |
| 工作室任务资产  | 数据目录下 `studio/{product}/{taskId}/`                                                    | `./data/studio/{product}/` |
| 知识库          | 数据目录下 `knowledge/knowledge.db`（日志模式 DELETE）、`knowledge/assets/{entryId}/`      | `./data/knowledge/`        |
| 音色试听        | 数据目录下 `voices/{id}.wav`。旧的 `.mp3` 仍可读。全局音色，不跟某条工作流走               | `./data/voices/`           |
| 工作流朗读      | 数据目录下 `workflow/audio/{id}.wav` 或 `{id}.mp3`，跟节点选的输出格式走。两种扩展名都能读 | `./data/workflow/audio/`   |
| 云盘同步对端    | `data/local-config.json` 的 `remoteDataDir`                                                | 这台电脑的云盘 `data` 目录 |

- 数据目录、云盘备份只在顶栏模式按钮后面的「应用配置 → 本机」，写入 `data/local-config.json`。数据目录被当前进程读过后要重启才换；知识库引擎同样在首次读取后锁定，改了要重启引擎
- `dataDir` 用相对路径（`./data`）。`remoteDataDir` 指向云盘里的 data 目录，推到云盘的 `local-config.json` 与这里相同
- 供应商凭据和高德 Key 在「应用配置」，存在浏览器 `fanyu-app-settings`。对话设置在 `fanyu-chat-settings`。旧版若把凭据和高德 Key 写在对话键里，读取时拆到应用键。逆地理请求带上高德 Key，未填写则失败
- `pnpm sync:data:push` 本地→云盘。应用库写成新的 `app-YYYYMMDD-HHmm.db`，知识库写成 `knowledge/knowledge-YYYYMMDD-HHmm.db`，目录与本地一致，不覆盖已有的库；推完每类只留最近 3 份，更早的自动删除。`pnpm sync:data:pull` 各取最新一份快照覆盖本地 `app.db`、`knowledge/knowledge.db`；没有快照时仍用云盘上的 `app.db`、`knowledge/knowledge.db`。chats / studio / knowledge 附件、`voices/` 和 `workflow/` 仍是目录镜像（镜像不碰 `knowledge.db` 和知识库快照），同步前也要关掉知识库引擎。pull 覆盖本地数据，云盘路径与推上去的配置一致
- 同步前先打印本地库与云盘最新快照的修改时间；`push` 时云盘更新、或 `pull` 时本地更新，会提示方向风险并要求确认（`--yes` 可跳过）。先看比对再选方向，避免推错或拉错
- **硬规则见 [data-sync.md](data-sync.md)**：同步前必须关应用并 `pnpm db:checkpoint`，确认无 `-wal`/`-shm` 后再 sync；禁止用 `--yes` 绕过 WAL 风险中止
- 工作流重新运行会覆盖该工作流旧 `workflow_runs` 与其朗读文件。历史脏数据（多余 run 行、无引用的 `workflow/audio`）用 `pnpm purge:workflow-audio` 一次性清理；同样先关应用并 checkpoint
- 明文落盘 + 云盘同步不适合高敏感内容
