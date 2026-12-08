# 凡域

基于 **Next.js App Router + TypeScript + Vercel AI SDK + Ant Design X** 的 AI 对话、工作室与工作流应用。样式使用 CSS Modules / Ant Design（**不使用 Tailwind**）。

协作约定与分层细则见 [AGENTS.md](./AGENTS.md)。按文件生效的细则见下方 [Agent 规则](#agent-规则)。

## 功能

- **流式对话**：Think、联网引用、停止生成；刷新可还原思考与来源
- **多 Provider**：对话默认 DeepSeek，也可切火山方舟 / 智谱；按消息复杂度路由 `pro` / `lite` / `mini`
- **工具**：文生图与改图、DESIGN.md 落盘、联网搜索
- **工作室**：产品精修、商业分析、产品模特、电商设计、长文、图文、小说
- **AI 工作流**：画布编排开始、大模型、条件、确认与结束；停在确认节点后可继续
- **Skills**：品牌规范板、移动端 / Web 设计；出图后可导出 DESIGN.md
- **附件**：图片、PDF、txt / md、docx（最多 10 个，单文件 10MB）
- **主题**：浅色 / 深色 / 跟随系统（SSR 无闪白）
- **持久化**：本地 SQLite + 可选云盘镜像；侧栏可进「对话管理」筛选与批量删除

## 技术栈

| 依赖                                                       | 版本      | 用途               |
| ---------------------------------------------------------- | --------- | ------------------ |
| Next.js                                                    | 16.x      | App Router         |
| React                                                      | 19.x      | UI                 |
| Vercel AI SDK（`ai` / `@ai-sdk/react` / `@ai-sdk/openai`） | 7.x / 4.x | 流式对话、工具     |
| Ant Design X + Ant Design                                  | 2.x / 6.x | 对话 UI / 基础组件 |
| `@xyflow/react`                                            | 12.x      | 工作流画布         |
| Drizzle + better-sqlite3                                   | —         | 会话与资产存储     |
| TypeScript、ESLint、Prettier、Vitest、Husky、Commitlint    | —         | 工程化             |

## 快速开始

需要 **Node.js 22+**、[pnpm](https://pnpm.io/) 和 [uv](https://docs.astral.sh/uv/)（知识库引擎用）。

```bash
pnpm install
pnpm run dev
```

`pnpm run dev` 会同时启动 Next.js 和知识库引擎，日志分别以 `[web]`、`[knowledge]` 开头。没装 uv 时引擎起不来，其他功能照常，只是知识库不可用。

打开 [http://localhost:3000](http://localhost:3000)。有历史则进最近会话，否则进入草稿 `/chat`；首条发送后进入 `/chat/[id]`。侧栏还有工作室 `/studio`、AI 工作流 `/workflow`，底部可进对话管理 `/chat/manage`。

供应商凭据和高德 Key 在顶栏模式按钮后面的「应用配置」里填写，存在这台浏览器。对话用的模型在对话页「对话设置」。数据目录和云盘备份在「应用配置 → 本机」，写入 `data/local-config.json`。数据目录用相对路径 `./data`，云盘目录与推到云盘的配置一致。应用不读取 `.env.local`。

## 常用命令

| 命令                                 | 说明                                                  |
| ------------------------------------ | ----------------------------------------------------- |
| `pnpm run dev` / `build` / `start`   | 开发（含知识库引擎）/ 构建 / 生产                     |
| `pnpm run dev:web` / `dev:knowledge` | 只启动 Next.js / 只启动知识库引擎                     |
| `pnpm run lint` / `format` / `test`  | ESLint / Prettier / Vitest                            |
| `pnpm test:coverage` / `typecheck`   | Vitest 覆盖率 / `tsc --noEmit`                        |
| `pnpm test:knowledge` / `test:all`   | 知识库引擎 pytest / 类型检查 + Vitest + pytest        |
| `pnpm run db:generate`               | 对照 `schema.ts` 生成 `drizzle/` 迁移 SQL（不改库）   |
| `pnpm run db:migrate`                | CLI 把未应用迁移写入 `app.db`（不启动 Next 时用）     |
| `pnpm db:checkpoint`                 | 将 `app.db` 的 WAL 合回主库（同步前用）               |
| `pnpm sync:data:push` / `pull`       | 本地 data ↔ 云盘 data（pull 覆盖本地数据）            |
| `pnpm purge:workflow-audio`          | 清理多余 workflow_runs 与无引用的朗读音频（先关应用） |

## 数据与备份

| 路径                      | 内容                                    |
| ------------------------- | --------------------------------------- |
| 数据目录 `./data/chats/`  | 会话图片、DESIGN.md                     |
| 数据目录 `./data/app.db`  | 应用库（会话、工作室任务、工作流，WAL） |
| 数据目录 `./data/studio/` | 工作室任务资产                          |

```bash
# 同步前：先停掉 pnpm dev，再把 WAL 合回主库
pnpm db:checkpoint
pnpm sync:data:push              # 本地 → 云盘（先比对库时间；云盘更新时需确认）
pnpm sync:data:pull              # 云盘最新快照 → 本地（先比对；本地更新时会再提醒）
pnpm sync:data:pull -- --yes     # 跳过确认
pnpm purge:workflow-audio        # 清理多余运行记录与无引用朗读音频（先关应用）
```

`db:checkpoint` 执行 `PRAGMA wal_checkpoint(TRUNCATE)`，清理残留的 `app.db-wal` / `-shm`；若 sync 因 WAL 风险检测中止，关应用后跑一次即可。明文落盘不适合高敏感内容。

## 数据库迁移

表结构的真相在 `src/lib/db/schema.ts`；可执行的变更脚本在 `drizzle/`（须进 Git）。目标库由 `data/local-config.json` 的数据目录解析（其下的 `app.db`）。`db:generate` / `db:migrate` **不会**随 `dev` / `build` 自动执行。

### `pnpm run db:generate` — 生成迁移（不改库）

对照当前 `schema.ts` 与 `drizzle/meta` 里上一份快照的差异，在 `drizzle/` 写出新文件，例如：

- `0008_xxx.sql` — 待执行的 SQL
- `meta/0008_snapshot.json` — 新快照
- 更新 `meta/_journal.json` — 登记本条迁移

**何时跑**：改了 `schema.ts`（加表 / 加列 / 改索引等）之后。不改 schema 不必跑。

**建议步骤**：

```bash
# 1. 改完 schema.ts
pnpm run db:generate

# 2. 打开 drizzle/ 下新生成的 .sql，确认无误后提交整个 drizzle/
# 3. 继续开发；见下方「如何应用到库」
```

注意：本命令**只写文件、不碰** `app.db`。没有生成新 SQL，后面怎么 migrate 库结构也不会变。

### `pnpm run db:migrate` — CLI 应用迁移（改库）

把 `drizzle/` 中**尚未应用到当前库**的 SQL 按 journal 顺序执行进 `app.db`。

**何时跑**：

- 不启动 Next，只想先把本地库结构更新好
- CI / 脚本里单独迁库
- 拉代码后想立刻对齐，而不等应用首次读库

空跑（没有未应用迁移）一般是安全的 no-op。

### 如何应用到库（二选一）

| 方式     | 说明                                                             |
| -------- | ---------------------------------------------------------------- |
| 日常开发 | `pnpm run dev` 后，首次访问数据库时 `getDb()` 会自动 `migrate()` |
| CLI      | `pnpm run db:migrate`，立刻写库、无需启动 Next                   |

两者效果同类：都只执行「还没跑过」的迁移。推荐习惯：

```text
改 schema.ts → db:generate → 检查并提交 drizzle/ → pnpm run dev
（需要立刻改库或不跑 Next 时再补 db:migrate）
```

## 目录结构

```
src/
  app/chat/            # 对话页（_components / _utils / _hooks）
  app/studio/          # 工作室页（各产品子路由 + 共用 _components）
  app/workflow/        # AI 工作流（列表 + 画布）
  app/api/<域>/        # route.ts 薄壳 + _server + _shared
  components/          # 全局通用 UI
  stores/              # 跨路由状态（应用配置、对话设置）
  lib/                 # 平台内核：db / skills / client / server / theme
drizzle/               # SQL 迁移（db:generate 产出）
scripts/               # checkpoint / sync-data 等 Node 脚本
```

前端跟页面路由、服务端跟 API 路由；细节见 [AGENTS.md](./AGENTS.md)。

## 工作室

入口 `/studio`。各产品任务资产落在 `data/studio/{product}/`：

| 产品     | 路径                        | 说明                                               |
| -------- | --------------------------- | -------------------------------------------------- |
| 产品精修 | `/studio/product-retouch`   | 精修与多视角，标准化出图                           |
| 商业分析 | `/studio/business-analysis` | 定位、卖点与视觉方向                               |
| 产品模特 | `/studio/product-model`     | 参考产品与模特，统一多视角出图                     |
| 电商设计 | `/studio/ecommerce`         | 主图 / 详情图 / 营销海报（主题规划，不跑商业分析） |
| 长文     | `/studio/long-article`      | 选题调研、内容思路、成稿与配图                     |
| 图文     | `/studio/image-text`        | 图文内容、生图与手机预览                           |
| 小说     | `/studio/novel`             | 世界观、选题到卷章与正文                           |

## 工作流

入口 `/workflow`，画布在 `/workflow/[id]`。定义写在 `app.db` 的 `workflows`（不含供应商密钥）；一次运行记在 `workflow_runs`，停在确认节点后可接着跑。

| 节点   | 说明                                                                    |
| ------ | ----------------------------------------------------------------------- |
| 开始   | 本次要填的输入                                                          |
| 大模型 | 节点上另选 DeepSeek / 方舟 / 智谱与模型；可开定位、联网。密钥用应用配置 |
| 条件   | 等于、包含、为空、不为空；未命中走否则                                  |
| 确认   | 从上游选项里选一项，或确认整段正文后继续                                |
| 结束   | 挑上游字段作为本次输出                                                  |

新建默认是「开始 → 大模型 → 结束」。

## 对话与工具

主对话用哪家供应商、哪档模型，在对话页「对话设置」里选；凭据在「应用配置」。工具跑完后主模型再汇总。

| 工具             | 作用                                                                       |
| ---------------- | -------------------------------------------------------------------------- |
| `generate_image` | 文生图 / 改图（多参考图）；按所选生图模型路由 Provider                     |
| `save_design_md` | DESIGN.md 落盘，对话内仅下载卡片                                           |
| `web_search`     | 联网搜索。方舟走 SDK 原生工具；DeepSeek / 智谱走本地工具调 DeepSeek Search |

生图和改图在「对话设置」里选供应商与模型（老张、方舟、API易）；工作室由表单显式选择。清单见 [`registry.ts`](src/app/api/images/_server/registry.ts)：Seedream 4.5 / 5.0 Lite、Gemini Flash Image / Lite、GPT Image 2.5（官转 Flare / Sunburst、官逆 VIP，以及仅老张的网页版）。API易与老张共用 GPT Image 2.5 的官转和官逆。图片经 `GET /api/images/[assetId]` 展示，勿直链上游 CDN。

## Skills

`/<id>` 或 Suggestion 调用用户面向 skill；知识库 skill（`userInvocable: false`）由意图 / 伴随激活注入。

| Skill                          | 说明                             |
| ------------------------------ | -------------------------------- |
| `brandkit`                     | 品牌规范板                       |
| `mobile-design` / `web-design` | 移动端 / Web 设计参考图          |
| `design-md`                    | 知识库：出图后按需落盘 DESIGN.md |

新增与注入规则见 [agent-rules/skills-activation.md](./agent-rules/skills-activation.md)。

## Agent 规则

按文件生效的细则写在 [agent-rules](./agent-rules)。改完运行 `pnpm rules:render`，生成 Cursor 与 Claude Code 的副本；`pnpm rules:check` 检查副本是否与源文件一致。文件名索引在 [AGENTS.md](./AGENTS.md) 的「领域约定」。始终要遵守的总约定仍写在 `AGENTS.md`。

`alwaysApply: false` 且写了 `paths` 时，碰到匹配文件才注入。Cursor 把这些路径用逗号拼成 `globs`，Claude Code 使用 `paths`。`alwaysApply: true` 且不写 `paths` 时，两边每次对话都加载。

| Agent          | 按文件生效的字段                                                                |
| -------------- | ------------------------------------------------------------------------------- |
| Cursor         | `.cursor/rules/*.mdc` 的 `globs`（由 `paths` 生成，`alwaysApply: false`）       |
| Claude Code    | `.claude/rules/*.md` 的 `paths`（由同一份源文件生成）                           |
| GitHub Copilot | `.github/instructions/*.instructions.md` 的 `applyTo`。脚本不生成，要另写一份。 |

## 提交

[Conventional Commits](https://www.conventionalcommits.org/)，description 用中文简体（如 `feat(chat): 新增流式对话`）。commitlint + husky / lint-staged 会校验并格式化暂存文件。

## 协议与文档

[MIT License](./LICENSE) · [AGENTS.md](./AGENTS.md) · [Next.js](https://nextjs.org/docs) · [AI SDK](https://ai-sdk.dev/docs) · [Ant Design X](https://x.ant.design/docs/react/introduce)
