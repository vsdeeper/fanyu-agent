---
description: 主对话循环、模型运行时，以及图片资产展示
alwaysApply: false
paths:
  - 'src/app/api/chat/_server/**'
  - 'src/app/api/images/**'
  - 'src/app/api/studio/**'
  - 'src/lib/model/**'
  - 'src/stores/chat-settings*'
  - 'src/app/chat/_components/Chat/AiBubbleContent/GenerateImageBlock/**'
---

# 生图与主 Agent

## 主对话循环

- 入口：[`src/app/api/chat/route.ts`](../../src/app/api/chat/route.ts)，经 `generate_image` tool 出图/改图
- `stopWhen`：`isLoopFinished()` 自然终止 + `stepCountIs(40)` 兜底（`MAX_TOOL_LOOP_STEPS`）

## 模型选型

- 应用配置是供应商凭据（`providerConfigs`）和高德 Key，存在 localStorage `fanyu-app-settings`。对话设置是 `ChatSettings`（供应商选择、模型、思考强度、生图/改图），存在 `fanyu-chat-settings`。两者都由 `src/stores/chat-settings` 读写
- 对话与工作室发请求时合成 `ModelRuntimeSettings`（凭据 + 对话设置），由 `runWithModelSettings` 注入 ALS。`getModelSettings()` 读到的是这份运行时配置
- 生图选型在对话设置的 `generateImage` / `editImage`；无 ALS 运行时配置时 `resolveImageModelId` 与 provider 客户端直接抛错
- Provider：老张 Gemini / GPT Image、方舟 Seedream 等（凭据来自应用配置，随 `providerConfigs` 进入请求）
- 清单与能力：`registry.ts`（`listImageModels` / `describeImageModels`）；尺寸：`IMAGE_SPEC_BY_MODEL_ID`
- 供应商、模型、高德 Key、数据目录、云盘备份都不读取 `.env.local`

## 资产与前端展示

- 图片：数据目录下 `chats/images/{chatId}/`；表 `image_assets`
- DESIGN.md：数据目录下 `chats/docs/{chatId}/`，经 `save_design_md`；前端下载卡片，不贴全文
- 展示：`GET /api/images/[assetId]` + antd `Image`；勿直接用上游临时 CDN URL
- 改图入参用本地 data URL/base64，避免 URL 过期导致下一轮 edit 失败
- `execute` 返回完整 output（含 `assetId`/`url`）供落盘与 `GenerateImageBlock`；`toModelOutput` 返回不含 `url` 的摘要，避免正文重复插图
- 历史正文若含 `/api/images/` Markdown，仍可能与 `GenerateImageBlock` 重复（未做前端过滤）
