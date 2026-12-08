---
description: 会话消息落盘、/chat 路由，以及 ChatShell 不因首条发送卸载
alwaysApply: false
paths:
  - 'src/app/chat/**'
  - 'src/app/api/chats/**'
  - 'src/app/api/chat/_server/**'
---

# 数据模型与路由

- 表：`chats` + `messages`（`messages.data` 存完整 **UIMessage** JSON，含 reasoning / source-url）
- 调方舟前仍用 `pruneMessages` 去掉历史 reasoning；**持久化与模型入参解耦**，勿把落盘也 prune 掉
- `/`：有历史进最近会话，否则 `/chat`
- `chat/[[...id]]`：承载草稿 `/chat` 与 `/chat/[id]`（多段路径 `notFound`）
- 侧栏「开启新对话」→ `/chat`；首条发送 → `replace('/chat/[id]')`
- Chat 挂在 `ChatShell`（`chat/[[...id]]/layout`），避免首条发送 remount 丢流；侧栏在根 AppLayout，切换 id 不卸载
