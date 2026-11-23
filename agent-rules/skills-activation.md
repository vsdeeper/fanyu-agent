---
description: Skills 的 Discovery、Activation、信度和粘滞
alwaysApply: false
paths:
  - 'src/lib/skills/**'
---

# Skills 渐进披露

两层注入（Execution / references 预留）：**Discovery → Activation**。

| 层         | 行为                                                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Discovery  | 每轮 `instructions` 常驻目录（`id` + `name` + `description`），见 `buildSkillCatalogPrompt`；不含指令正文；区分可调用 vs 知识库（`userInvocable: false`） |
| Activation | 仅本轮加载完整 `instructions`；来源：手动 `/<id>`（跳过阈值）、意图达阈值、`coActivateWith` 伴随激活；取并集                                              |

补充规则：

- **不可调用**（`userInvocable: false`）：不进 Suggestion、不识别 `/<id>`；仍可 Discovery + 意图/伴随注入（如 `design-md`）
- **信度**（`src/lib/skills/server/constants.ts`）：High ≥ 0.70 激活；Medium 0.55–0.69 默认不激活；Low < 0.55 不激活；sticky 短 follow-up 可降阈
- **粘滞**：`metadata.skillIds` 只增不减，供 Tags / follow-up；**≠** 每轮注入正文
- **去重**：已激活 skill 在 `/token` 处只保留 `【Skill：name】`；历史令牌不再展开
- **观测**：服务端日志 `[skills] intent-match`，不返回客户端
