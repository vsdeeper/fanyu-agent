---
description: 云盘同步硬规则：先 checkpoint，禁止用 --yes 绕过 WAL 风险
alwaysApply: true
---

# 云盘同步硬规则

触发词：同步 data / 推云盘 / `sync:data:push` / `sync:data:pull` / `db:checkpoint`。

## 必须顺序

1. 确认 Next 与知识库引擎已关闭（或用户已知晓仍开着）
2. 执行 `pnpm db:checkpoint`，确认 `app.db-wal` / `app.db-shm` **已清除**
3. 再执行 `pnpm sync:data:push` 或 `pnpm sync:data:pull`

缺任一步都不要开跑 sync。

## 禁止

- 检测到 `-wal` / `-shm` / `-journal` 时仍同步
- 用 `--yes` 绕过 WAL / 资产缺失等**风险中止**
- 先 push 再补 checkpoint

`--yes` 只用于「风险已清、仅时间方向需确认」且用户明确同意的情况；默认不用。

## 失败时

checkpoint 后仍有副档 → 停，让用户关应用后再 checkpoint，不要 `--yes` 硬推。
