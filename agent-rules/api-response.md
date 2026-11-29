---
description: JSON API 统一信封、业务码和用户可见 message
alwaysApply: false
paths:
  - 'src/app/api/**/*.ts'
  - 'src/lib/server/api-response.ts'
---

# JSON API 响应

统一信封：`{ code: number; message: string; data: T | null }`

| 结果 | `code` | `message`    | `data`   | HTTP                     |
| ---- | ------ | ------------ | -------- | ------------------------ |
| 成功 | `0`    | `'ok'`       | 业务载荷 | 200                      |
| 失败 | ≠ 0    | 中文可读描述 | `null`   | 保留语义（400/404/502…） |

客户端以 `code === 0` 判成功。工具：[`api-response.ts`](../../src/lib/server/api-response.ts) — `jsonOk` / `jsonFail` / `readApiData`。

**用户端 `message`：**

- 勿暴露业务码含义、Provider/SDK 原文、`err.message`
- 上游不可用：「XX 服务暂不可用」
- 用户输入问题：简短说明缺什么
- 兜底：「服务暂时不可用，请稍后重试」

业务码（`ApiErrorCode`）：`40001` 参数无效、`40401` 会话不存在、`40407` 知识库条目不存在、`40408` 音色不存在、`40906` 知识库条目改过（再次添加需确认覆盖）、`40907` 音色已被工作流使用、`40908` 音色重名、`50201` 高德上游失败、`50202` 语音服务失败、`50303` 知识库服务不可用（引擎没启动）；`50301`/`50302` 保留未用。

**例外：**

- `POST /api/chat` 成功为 AI SDK SSE 流，非 JSON 信封；其 400 仍走信封
- RSC 直调 `store` 不经 HTTP，无需信封
