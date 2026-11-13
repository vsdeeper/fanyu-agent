<!-- BEGIN:nextjs-agent-rules -->

# 注意：这不是你熟悉的旧版 Next.js

本版本包含破坏性变更 — API、约定与文件结构可能都与训练数据不同。编写任何代码前，请先阅读 `node_modules/next/dist/docs/` 中的相关指南，并留意弃用提示。

<!-- END:nextjs-agent-rules -->

# 凡域

> AI 对话语言默认使用中文简体。

## 目录

1. [入门](#入门)
2. [目录与分层约定](#目录与分层约定)
3. [领域约定](#领域约定)
4. [编码约定](#编码约定)
5. [应做与不应做](#应做与不应做)

---

## 入门

### 项目概述

基于 **Next.js App Router + TypeScript + Vercel AI SDK + @ant-design/x** 的 AI 对话前端脚手架。样式使用 CSS Modules / Ant Design。

| 项        | 值                                 |
| --------- | ---------------------------------- |
| 应用名称  | 凡域                               |
| 包管理器  | pnpm                               |
| Node 版本 | 未在 package.json 指定（建议 22+） |

### 技术栈

| 依赖包                      | 版本 | 使用场景                                     |
| --------------------------- | ---- | -------------------------------------------- |
| next                        | 16.x | App Router 框架                              |
| react / react-dom           | 19.x | UI 运行时                                    |
| typescript                  | 5.x  | 类型系统                                     |
| ai                          | 7.x  | Vercel AI SDK 核心（streamText 等）          |
| @ai-sdk/react               | 4.x  | 前端 `useChat` 等 Hooks                      |
| @ai-sdk/openai              | 4.x  | OpenAI 模型 Provider                         |
| @ant-design/x               | 2.x  | AI 对话 UI 组件（Bubble / Sender / Welcome） |
| antd                        | 6.x  | 基础组件与中文 locale                        |
| @ant-design/nextjs-registry | 1.x  | App Router SSR 样式注入                      |
| zod                         | 4.x  | Schema 校验（工具调用等）                    |

### 开发命令

```bash
pnpm install
pnpm run dev            # 同时启动 Next.js 和知识库引擎（引擎需要 uv）
pnpm run dev:web        # 只启动 Next.js
pnpm run dev:knowledge  # 只启动知识库引擎（Python，需要 uv），见 knowledge-engine/README.md
pnpm run lint
pnpm run format
pnpm run test
pnpm run test:knowledge
pnpm run build
```

本地对话前，在右下角「应用配置」填写供应商凭据、高德 Key、数据目录和云盘备份；对话用的模型在对话页「对话设置」。应用不读取 `.env.local`。

### 测试

- 测试文件与被测文件同目录。`*.test.ts` 跑 Node，`*.test.tsx` 跑 jsdom（`test/setup-dom.ts`）。
- 共用工具在仓库根 `test/`：`helpers/memory-db.ts` 用 `drizzle/` 真实迁移建内存库，`helpers/render.tsx` 包上 antd 与主题，`helpers/api.ts` 断言 JSON 信封。
- `pnpm test` 跑 Vitest。`pnpm test:knowledge` 跑知识库引擎 pytest（真实 embedding，需要 uv）。`pnpm test:coverage` 带覆盖率。`pnpm typecheck` 是 `tsc --noEmit`。`pnpm test:all` 依次跑类型检查、Vitest 和 pytest。
- 提交只跑 lint-staged。推送时 `.husky/pre-push` 跑 typecheck、Vitest，以及本机有 uv 时的 pytest。急着推可用 `git push --no-verify`，GitHub Actions 仍会跑 lint、typecheck、覆盖率和 pytest。

### 提交规范

采用 [Conventional Commits](https://www.conventionalcommits.org/)，**description 使用中文简体**。

```text
<type>[optional scope]: <中文描述>
```

常用 type：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `chore` / `ci` / `build`

```text
feat(chat): 新增流式对话与停止生成
fix(api): 修复消息转换失败导致的 500
docs(agents): 补充本地启动与环境变量说明
refactor(ui): 抽离 Chat 组件
chore(deps): 升级 eslint 与 prettier
```

**只写一行**：不加 body 段落，不罗列改了哪些文件、为何这么改。改动再复杂也只留标题，细节看 diff。

- commit-msg：commitlint（`@commitlint/config-conventional`）
- pre-commit：husky + lint-staged（ESLint / Prettier）

---

## 目录与分层约定

实现**跟路由走**：前端在 `app/<页面域>/`，服务端在 `app/api/<域>/`。`src/lib/` 只放无独立产品面的平台内核（`db` / `client` / `server` / `theme` / `skills` / `model` / `geo`）。跨路由 zustand 放 `src/stores/`。

skills 同时被 Sender UI 与 `stream-chat` 使用，故留在 `lib/`。本地 tool 是 chat 这一轮 `streamText` 的适配器，放在 `app/api/chat/_server/tools/`，`execute` 再调 `app/api/images/_server`、`app/api/docs/_server` 等。

无独立页面的能力（images / docs / geo）只出现在 `app/api/<域>/`，不建空的 `app/images` 等页面。

### 目录树

```
src/
  app/                     # 按路由收敛：页面前端 + API 实现
    chat/                  # 对话产品面（前端）
      layout.tsx
      [[...id]]/page.tsx
      _hooks/              # 页面级共享 Hook；勿放 Node 代码
      _utils/              # 页面级共享工具与常量；勿放 Node 代码
      _components/         # ChatShell / ChatSidebar / Chat / AuxiliaryPanel
    studio/                # 工作室产品面（前端）
      _utils/ / _hooks/ / _components/
      ecommerce/
      business-analysis/ / product-model/ / product-retouch/
      long-article/ / image-text/ / novel/
    knowledge/             # 知识库产品面（前端）：列表、检索、详情
      _components/         # KnowledgeLanding
    api/
      chat/                # POST /api/chat
        route.ts           # HTTP 薄壳
        _shared/           # Client 也要对齐的契约
        _server/           # handle-post / stream-chat / tools
      chats/               # 会话 CRUD
        route.ts / [id]/route.ts
        _shared/types.ts
        _server/           # store / handle-*
      studio/              # 共用 generate + 各产品 tasks
        generate/route.ts
        _shared/ / _server/
        ecommerce/ / business-analysis/ / product-model/
        product-retouch/ / long-article/ / image-text/ / novel/
      knowledge/           # 知识库：转发 knowledge-engine；提取会话消息与附件
        route.ts / [id]/route.ts / [id]/assets/[assetId]/route.ts / search/route.ts
        _shared/ / _server/
      geo/ / images/ / docs/
    page.tsx / layout.tsx / global.css
  components/              # 全局通用 UI（无业务耦合）
  hooks/                   # 全局通用 Hook
  stores/                  # 跨路由 zustand（如 chat-settings）；组件私有 store 仍 colocate
  lib/                     # 平台内核：db / skills / client / server / theme / model / geo
public/
drizzle/                   # SQL migrations
knowledge-engine/          # Python 知识库引擎（FastAPI + uv）：存储、切块、向量化、混合检索
```

知识库的存储与检索在 `knowledge-engine/`，只监听 `127.0.0.1:8765`。浏览器只访问 `/api/knowledge/*`，由 Next.js 转发，不直接访问引擎。sqlite-vec 相关 SQL 只写在引擎的 `vector_store.py`。

### 落点规则一览

| #   | 场景                                                  | 落点                                                                              |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | 组件专属（store / 纯函数 / 类型 / 常量 / Hook）       | `app/<页面域>/_components/<Component>/`（`utils.ts` / `constants.ts` / `hooks/`） |
| 2   | 页面级共享工具与常量（同路由多个**顶层**组件或 page） | `app/<页面域>/_utils/`（勿叫 `_lib`；勿在页面根平铺 `constants.ts`）              |
| 3   | 页面级共享 Hook                                       | `app/<页面域>/_hooks/`（勿叫 `hooks/`，否则成 URL 段）                            |
| 4   | 仅 Node / Route                                       | `app/api/<域>/_server/`（`import 'server-only'`）                                 |
| 5   | Client + Server 共用类型 / 纯函数 / 常量              | 该 API 域 `_shared/`（Client **只允许** import `_shared`）                        |
| 6   | 无独立产品面                                          | `src/lib/`（横切：浏览器 `lib/client/`，Node `lib/server/`）                      |
| 7   | 跨路由、无业务耦合 UI / Hook                          | `src/components/` / `src/hooks/`                                                  |
| 8   | 工作室跨产品子路由复用 UI                             | `app/studio/_components/`（专属 Hook/常量仍放该组件目录）                         |
| 9   | 跨路由共享 zustand                                    | `src/stores/`（组件私有 UI store 仍放 `_components/<Component>/store.ts`）        |

**命名约束：**

- `_` 前缀沿用 `_components`：不是 URL 段
- 页面域**不设** `_lib` / `_server`
- API 域**不设** `_utils` / `_hooks`
- `_utils/` 内文件避免 App Router 保留名（不可用 `route.ts`）

**禁止：**

- Client import `_server`
- `_server` barrel 把 `_shared` 与 server 实现混进同一个 `index.ts`
- 页面 import 另一页面的 `_components` / `_hooks` / `_utils`
- 把 store / Provider / stream-chat 放进 `_utils` 或 `_hooks`
- 把页面/组件私有 Hook 放进 `src/hooks`
- 把组件私有 UI store 塞进 `src/stores/`（仅跨路由共享才进 stores）

### 依赖方向

```text
app/chat Client      →  _hooks、_utils、_components、lib/skills、lib/client、lib/model、
                        stores、api/*/ _shared、components、hooks
app/chat RSC         →  同上 + app/api/chats/_server/store
app/studio Client    →  studio/_hooks、_utils、_components、stores、lib/model、
                        api/studio/_shared、api/studio/{product}/_shared、
                        components
app/api/<域>/_server →  本域 _shared、lib/db、lib/server、lib/model、其他域 _server（仅能力调用）
lib/*、src/hooks、src/stores →  禁止依赖 app/ 与任何产品实现
```

工作室：共用放 `api/studio/_server` + `_shared`；产品差异放 `api/studio/{product}/_server` 与 `_shared`。禁止共用层与子域混进同一 barrel `index.ts`。

允许的跨域服务端调用：`api/chat/_server/stream-chat` → images / docs / geo；`api/studio/_server` 生图 → `api/images/_server`；`api/knowledge/_server` 只读调用 `api/chats/_server/store`、`api/images/_server`、`api/docs/_server`（添加时读消息和附件文件）。模型契约在 `lib/model`（`types` / `constants` / `settings`），Node 运行时在 `lib/model/server`（ALS、对话 Provider、短标题、DeepSeek 搜索）。各产品域只依赖内核，不互相引用对方的模型实现。Client 只引用 `lib/model` 下不带 `server-only` 的文件。`UserLocation` 在 `lib/geo/types.ts`，geo 域 `_shared` 再导出。

### API 域约定

#### Route 一览

| API Route                 | 实现目录                | 说明                                          |
| ------------------------- | ----------------------- | --------------------------------------------- |
| `app/api/chat/`           | `_server/`              | 流式对话、会话提交、tools                     |
| `app/api/chats/`、`[id]/` | `_server/`              | 会话列表 / 新建 / 读取 / 删除                 |
| `app/api/studio/`         | `_server/` + 各产品子域 | 共用生图与任务；子路由见下                    |
| `app/api/geo/`            | `_server/`              | 逆地理、UserLocation                          |
| `app/api/images/`         | `_server/`              | 生图资源、Provider                            |
| `app/api/docs/`           | `_server/`              | DESIGN.md 等会话文档下载                      |
| `app/api/knowledge/`      | `_server/`              | 知识库条目、检索、附件；转发 knowledge-engine |

工作室子路由要点：

- 共用：`generate`
- 各产品：`{ecommerce,business-analysis,product-model,product-retouch,long-article,image-text,novel}/tasks`
- 另有：商业分析 `analyze`；电商 `analyze` / `rewrite-card`（主题规划，**不跑商业分析**）；长文 `research` / `plan` / `draft` / `images`

#### `route.ts` 职责上限

- 导出 Route 段配置（`runtime`、`maxDuration`、`dynamic` 等）
- 读取 `params` / `req` 等 HTTP 边界参数
- 调用同域 `_server/` 的 `handle-*` / `serve-*` 并 `return`
- 最外层 `try/catch` 与统一错误信封（若领域层未包）

业务不写进 `route.ts`，实现放同目录 `_server`。

#### 域内典型文件命名

| 文件                     | 位置                     | 说明                                            |
| ------------------------ | ------------------------ | ----------------------------------------------- |
| `handle-<动作>.ts`       | `_server/`               | HTTP 方法或 Route 入口                          |
| `parse-request.ts`       | `_server/`               | 请求体解析与校验                                |
| `store.ts` / `assets.ts` | `_server/`               | DAL（`import 'server-only'`）                   |
| `providers/<name>/`      | `_server/`               | 第三方 SDK 适配；`client.ts` **不是**浏览器模块 |
| `types.ts`               | `_shared/`               | **仅**类型；勿放运行时常量                      |
| `constants.ts`           | `_shared/` 或 `_server/` | 运行时常量；与 types 分离                       |

Client 需要的会话类型从 `app/api/chats/_shared/types.ts` 导入，**勿**从 `store.ts` 再导出。

#### 跨域复用

- 横切工具 → `lib/client/`（浏览器）/ `lib/server/`（Node）
- Agent skill 注册表 → `lib/skills`
- 跨路由 zustand → `src/stores/`
- 某域 Client+Server 共用 → 该 API 域 `_shared/`；仅 Node → `_server/`
- 勿塞回 `lib/` / `stores/`，除非 truly 全局 / 跨路由

#### 新增 API checklist

1. `app/api/<域>/.../route.ts` 建薄壳
2. Node 实现放同域 `_server/`（DAL 加 `server-only`）；两端契约放 `_shared/`
3. 多 Provider 时放 `_server/providers/<name>/`
4. 页面域不设 `_server`；API 域不设 `_utils` / `_hooks`
5. 不要加跨 `_server` / `_shared` 的域级 barrel `index.ts`

### 页面路由约定

- `page.tsx` / `layout.tsx`（RSC）可直调 `app/api/chats/_server/store`（如 `listChats()`）
- 路由 id 归一化放 `app/chat/_utils/chat-id.ts`
- UI 分层见下方「组件 / Hook / 常量」；跨页领域逻辑仍放对应 `api/<域>/_server` 或 `_shared`
- **`'use client'` 只打在被 Server Component 直接 import 的入口**（当前：`src/components/Providers`、`app/chat/_components/ChatShell`）。子树内勿重复标注

### 组件目录约定

| 层级       | 路径                       | 判定                   | 示例                    |
| ---------- | -------------------------- | ---------------------- | ----------------------- |
| 全局通用   | `src/components/`          | 无业务耦合，可跨路由   | `theme/`、`ModeSwitch/` |
| 工作室共用 | `app/studio/_components/`  | 跨工作室产品子路由复用 | `StudioImageUpload/`    |
| 页面级     | `app/<route>/_components/` | 仅该路由段；`_` 非 URL | `app/chat/_components/` |

页面级可引用全局 / 工作室共用；反向禁止。工作室产品页可引用 `app/studio/_components/`，勿反向依赖各产品 `_components`。

#### 单组件目录结构

有样式 / 测试 / 子文件时，**一个公开组件一个目录**（PascalCase）；colocation，勿单独堆 `styles/`：

```text
Button/
  Button.tsx              # 或 index.tsx
  Button.module.css       # 勿用 index.module.css
  Button.test.tsx
  constants.ts            # 组件专属常量（可选）
  utils.ts                # 组件级纯函数（可选）
  hooks/
    useButton.ts          # 组件专属 Hook（可选；勿与主文件平铺）
  SubButton/              # 子组件拆离
    SubButton.tsx
    SubButton.module.css
    constants.ts / utils.ts / hooks/
    index.ts
  index.ts                # 仅再导出，勿塞业务逻辑
```

仅单文件且无样式时可暂平铺：`components/Foo.tsx`。

#### 主文件约束

- **不在主文件内**定义子组件 / 方法 / 专属常量 / Hook → 分别进子目录、`utils.ts`、`constants.ts`、`hooks/`
- `utils.ts` 只放纯函数；Hook 勿写入 `utils.ts`
- Context 配套的 `useXxx` 与 Provider 同目录，不进三级 `hooks/`
- 抽离子组件时**同步带走**样式 / 方法 / 常量 / Hook
- **同一组件树内**跨子组件共享 → 可留父级对应文件
- **同页多个顶层组件**共用 → 上提到 `_utils/` / `_hooks/`（见下）

### Hook 目录约定

| 层级     | 路径                  | 判定                       | 示例                        |
| -------- | --------------------- | -------------------------- | --------------------------- |
| 全局     | `src/hooks/`          | 无业务耦合，可跨路由       | 按需创建                    |
| 页面私有 | `app/<route>/_hooks/` | 同路由多个组件或 page 共用 | 按需创建                    |
| 组件私有 | `<Component>/hooks/`  | 仅该组件使用               | `EcommerceTaskList/hooks/…` |

- 文件名 `useXxx.ts`；勿为空目录占位
- **就近上提**：单调用方 → 组件 `hooks/` → 同页多组件 → `_hooks/` → 跨路由无业务耦合 → `src/hooks/`
- 页面级必须 `_hooks/`；组件级 / 全局是 `hooks/`
- Hook ≠ 纯函数：禁止与 `_utils/` / `utils.ts` 互塞
- 工作室跨产品复用组件的私有 Hook → `app/studio/_components/<Component>/hooks/`
- **禁止**跨页面 import `_hooks`；**禁止**把页面/组件私有逻辑放进 `src/hooks`

### 常量目录约定

| 层级     | 路径                                                      | 判定                                           | 示例                                       |
| -------- | --------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------ |
| 组件专属 | `<Component>/constants.ts`                                | 仅该组件；同树子组件可留父级                   | `EcommerceStudio/constants.ts`             |
| 页面私有 | `app/<route>/_utils/constants.ts`（或按主题拆分）         | 同路由多个**顶层**组件或 page 共用             | `app/studio/ecommerce/_utils/constants.ts` |
| API 契约 | `api/<域>/_shared/constants.ts` 或 `_server/constants.ts` | Client+Server → `_shared`；仅 Node → `_server` | `api/docs/_shared/constants.ts`            |

**就近上提：**

1. 单调用方 → 组件 `constants.ts`
2. 同树多子组件 → 父级 `constants.ts`
3. 同页多个顶层组件 → `_utils/constants.ts` 或 `_utils/<主题>.ts`
4. 跨页契约 → API `_shared`
5. 跨路由无业务耦合 UI 常量 → `src/components/<Component>/constants.ts`

**禁止：**

- 页面根平铺 `constants.ts`（与 `_utils` / `_hooks` 分层不一致）
- 为「共享」伪造无关父组件依赖
- Client import `_server/constants.ts`
- 跨页面 import `_utils`；API 运行时常量勿塞进页面 `_utils`
- 在 `types.ts` 写 `export const`（types 只导出类型）

---

## 领域约定

### 会话持久化

#### 存储路径

| 用途            | 路径规则                                                                              | 默认                       |
| --------------- | ------------------------------------------------------------------------------------- | -------------------------- |
| 数据目录        | `data/local-config.json` 的 `dataDir`                                                 | `./data`                   |
| 会话图片 / 文档 | 数据目录下 `chats/images/`、`chats/docs/`                                             | `./data/chats/`            |
| 应用库          | 数据目录下的 `app.db`（WAL）                                                          | `./data/app.db`            |
| 工作室任务资产  | 数据目录下 `studio/{product}/{taskId}/`                                               | `./data/studio/{product}/` |
| 知识库          | 数据目录下 `knowledge/knowledge.db`（日志模式 DELETE）、`knowledge/assets/{entryId}/` | `./data/knowledge/`        |
| 云盘同步对端    | `data/local-config.json` 的 `remoteDataDir`                                           | 这台电脑的云盘 `data` 目录 |

- 数据目录、云盘备份只在右下角「应用配置 → 本机」，写入 `data/local-config.json`。数据目录被当前进程读过后要重启才换；知识库引擎同样在首次读取后锁定，改了要重启引擎
- `dataDir` 用相对路径（`./data`）。`remoteDataDir` 指向云盘里的 data 目录，推到云盘的 `local-config.json` 与这里相同
- 供应商凭据和高德 Key 在「应用配置」，存在浏览器 `fanyu-app-settings`。对话设置在 `fanyu-chat-settings`。旧版若把凭据和高德 Key 写在对话键里，读取时拆到应用键。逆地理请求带上高德 Key，未填写则失败
- `pnpm sync:data:push` 本地→云盘。应用库写成新的 `app-YYYYMMDD-HHmm.db`，知识库写成 `knowledge/knowledge-YYYYMMDD-HHmm.db`，目录与本地一致，不覆盖已有的库；推完每类只留最近 3 份，更早的自动删除。`pnpm sync:data:pull` 各取最新一份快照覆盖本地 `app.db`、`knowledge/knowledge.db`；没有快照时仍用云盘上的 `app.db`、`knowledge/knowledge.db`。chats / studio / knowledge 附件仍是目录镜像（镜像不碰 `knowledge.db` 和知识库快照），同步前也要关掉知识库引擎。pull 覆盖本地数据，云盘路径与推上去的配置一致
- 同步前先关应用，再跑 `pnpm db:checkpoint`（WAL 合回主库）；若仍残留 `-wal`/`-shm` 导致 sync 风险检测中止，关应用后重跑即可
- 明文落盘 + 云盘同步不适合高敏感内容

#### 数据模型与路由

- 表：`chats` + `messages`（`messages.data` 存完整 **UIMessage** JSON，含 reasoning / source-url）
- 调方舟前仍用 `pruneMessages` 去掉历史 reasoning；**持久化与模型入参解耦**，勿把落盘也 prune 掉
- `/`：有历史进最近会话，否则 `/chat`
- `chat/[[...id]]`：承载草稿 `/chat` 与 `/chat/[id]`（多段路径 `notFound`）
- 侧栏「开启新对话」→ `/chat`；首条发送 → `replace('/chat/[id]')`
- Chat 挂在 `ChatShell`，避免首条发送 remount 丢流；侧栏在 `chat/layout`，切换 id 不卸载

### 生图与主 Agent

#### 主对话循环

- 入口：[`src/app/api/chat/route.ts`](src/app/api/chat/route.ts)，经 `generate_image` tool 出图/改图
- `stopWhen`：`isLoopFinished()` 自然终止 + `stepCountIs(40)` 兜底（`MAX_TOOL_LOOP_STEPS`）

#### 模型选型

- 应用配置是供应商凭据（`providerConfigs`）和高德 Key，存在 localStorage `fanyu-app-settings`。对话设置是 `ChatSettings`（供应商选择、模型、思考强度、生图/改图），存在 `fanyu-chat-settings`。两者都由 `src/stores/chat-settings` 读写
- 对话与工作室发请求时合成 `ModelRuntimeSettings`（凭据 + 对话设置），由 `runWithModelSettings` 注入 ALS。`getModelSettings()` 读到的是这份运行时配置
- 生图选型在对话设置的 `generateImage` / `editImage`；无 ALS 运行时配置时 `resolveImageModelId` 与 provider 客户端直接抛错
- Provider：老张 Gemini / GPT Image、方舟 Seedream 等（凭据来自应用配置，随 `providerConfigs` 进入请求）
- 清单与能力：`registry.ts`（`listImageModels` / `describeImageModels`）；尺寸：`IMAGE_SPEC_BY_MODEL_ID`
- 供应商、模型、高德 Key、数据目录、云盘备份都不读取 `.env.local`

#### 资产与前端展示

- 图片：数据目录下 `chats/images/{chatId}/`；表 `image_assets`
- DESIGN.md：数据目录下 `chats/docs/{chatId}/`，经 `save_design_md`；前端下载卡片，不贴全文
- 展示：`GET /api/images/[assetId]` + antd `Image`；勿直接用上游临时 CDN URL
- 改图入参用本地 data URL/base64，避免 URL 过期导致下一轮 edit 失败
- `execute` 返回完整 output（含 `assetId`/`url`）供落盘与 `GenerateImageBlock`；`toModelOutput` 返回不含 `url` 的摘要，避免正文重复插图
- 历史正文若含 `/api/images/` Markdown，仍可能与 `GenerateImageBlock` 重复（未做前端过滤）

### Skills 渐进披露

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

### 主题系统

#### 状态与配置

- UI 状态：`src/components/theme/` — `ThemeProvider` + `useThemeMode()`
  - `mode`：实际生效 `'light' | 'dark'`
  - `preference`：用户选择 `'light' | 'dark' | 'system'`
  - `setMode` / `toggle`：三态循环 light → dark → system → light
- 主题 token：`src/lib/theme/` — `appTheme` / `darkTheme`（`cssVar.prefix: 'fanyu'`）
- 切换按钮：`src/components/ModeSwitch/`（ChatShell 顶栏右侧）

#### 持久化与 SSR

| 键                     | 存储         | 内容                                        |
| ---------------------- | ------------ | ------------------------------------------- |
| `fanyu-theme`          | localStorage | 偏好（可含 `'system'`）                     |
| `fanyu-theme-resolved` | cookie       | 解析后的 `'light' \| 'dark'`（SSR 防 FOUC） |

- `html[data-theme]` / `color-scheme` 永远写解析后的 light/dark
- `'system'` 用 `matchMedia` 实时解析；preference 为 system 时挂 `change` 监听
- 改键须同步：constants、`layout.tsx` 预挂载脚本、cookie 读写

#### 样式与 Layout

- CSS Module 用 `--fanyu-*` 即可换肤；无 antd token 的自定义色在 `global.css` 的 `html[data-theme='dark']` 覆盖
- **布局壳必须用 antd `Layout`**（否则 `Layout.*` 组件级 token 不 flush）

#### XMarkdown

- 同时引入 `light.css` / `dark.css`，用 `useThemeMode()` 切换 `x-markdown-light` / `x-markdown-dark`
- 变量覆写：[`src/lib/theme/XMarkdownTheme.css`](src/lib/theme/XMarkdownTheme.css) 映射到 `--fanyu-*`
- **引入顺序**：消费组件内紧跟 light/dark 之后 import 覆写层；**勿放 `global.css`**
- 浅/深 code 背景分别覆写 `--light-bg` / `--dark-bg`

---

## 编码约定

### 通用

- 对话、注释、提交说明默认中文简体
- 样式用 CSS Modules + Ant Design / Ant Design X
- 目录落点遵循上文「目录与分层约定」（组件 / Hook / 常量 / App Router）
- App Router 下避免 `Bubble.List` 点号子组件，改从独立路径导入（如 `@ant-design/x/es/bubble/BubbleList`）
- 改完对改动文件执行格式化；提交前由 lint-staged 检查
- 写 Next.js 相关代码前先查 `node_modules/next/dist/docs/`
- **`types.ts` 与 `constants.ts` 分离**：types 只导出类型；运行时常量放 `constants.ts`
- **文本框说明**：输入框、多行文本的说明放在标签旁的问号里，用 antd `Form.Item` 的 `tooltip`，悬停才显示。参照工作流「使用定位」。不要写成输入框下方的 `extra`。分组标题下的一句总说明可以留在标题旁边，那不是某个文本框的说明。

```tsx
<Form.Item label="会话目录" tooltip="图片、文档和应用库都在这个目录下">
  <Input />
</Form.Item>
```

- **弹窗操作按钮**：Modal、Drawer 的 footer（以及 `extra`）里的操作按钮默认纯文字，不加 `icon`，如「取消」「保存」「编辑」「删除」。主操作用 `type="primary"`，危险操作用 `danger`。

```tsx
<Flex justify="flex-end" gap={8}>
  <Button onClick={onCancel}>取消</Button>
  <Button type="primary" onClick={onSave}>
    保存
  </Button>
</Flex>
```

- **antd 反馈 API**：组件与 Hook 内用 `App.useApp()` 取 `message` / `modal` / `notification`。**禁止** `import { Modal, message } from 'antd'` 后再 `Modal.confirm`、`message.xxx`（吃不到动态主题，控制台会告警）。非 React 模块只用 `lib/client/antd-message` 注入的实例。参考 `src/app/chat/_components/ChatManageList/hooks/useChatManageList.ts`。

```ts
const { message, modal } = App.useApp();
modal.confirm({ ... });
message.warning('…');
```

### AI SDK v7

- `streamText` / `generateText` 用 **`instructions`**，**勿用**已废弃的 `system`
- 调用方舟 Responses API 必须传 `providerOptions: { openai: { store: false } }`，否则默认 `store:true` 会发 `item_reference` 导致方舟 `<nil>` 错误（见 `lib/model/server/providers/ark/constants.ts`）

### 代码注释

按「目的」分两类，勿混淆：

| 类型   | 何时写                     | 内容                               |
| ------ | -------------------------- | ---------------------------------- |
| 防回归 | **仅**真实修错的代码       | 原现象 / 根因 / 为何这样写、勿改回 |
| 意图   | 反直觉、易被误改、隐藏约束 | 「为什么」取舍；显而易见不写       |

规则：

- 判断：删掉注释后读者/AI 会不会改坏？会 → 写；不会 → 不写
- 只注「为什么」，不注「是什么」
- 「修复 / 防回归 / 勿再踩 / 否则会 BUG」**只能**出现在修复 diff 所改行上；新增行出现即违规
- 业务逻辑函数须有基本说明注释（职责、入参/返回值要点）；显而易见的单行包装或框架生命周期回调可从简

### 配置

- 供应商凭据、高德 Key 在浏览器「应用配置」（localStorage `fanyu-app-settings`）；对话的模型选型在对话页「对话设置」（`fanyu-chat-settings`）
- 数据目录、云盘备份在 `data/local-config.json`，由「应用配置 → 本机」写入。数据目录用相对路径；云盘路径会原样同步到云盘上的配置
- 代码不读取 `.env.local`。缺凭据或目录时提示去应用配置填写，缺模型选型时提示去对话设置

### JSON API 响应

统一信封：`{ code: number; message: string; data: T | null }`

| 结果 | `code` | `message`    | `data`   | HTTP                     |
| ---- | ------ | ------------ | -------- | ------------------------ |
| 成功 | `0`    | `'ok'`       | 业务载荷 | 200                      |
| 失败 | ≠ 0    | 中文可读描述 | `null`   | 保留语义（400/404/502…） |

客户端以 `code === 0` 判成功。工具：[`api-response.ts`](src/lib/server/api-response.ts) — `jsonOk` / `jsonFail` / `readApiData`。

**用户端 `message`：**

- 勿暴露业务码含义、Provider/SDK 原文、`err.message`
- 上游不可用：「XX 服务暂不可用」
- 用户输入问题：简短说明缺什么
- 兜底：「服务暂时不可用，请稍后重试」

业务码（`ApiErrorCode`）：`40001` 参数无效、`40401` 会话不存在、`40407` 知识库条目不存在、`40906` 知识库条目改过（再次添加需确认覆盖）、`50201` 高德上游失败、`50303` 知识库服务不可用（引擎没启动）；`50301`/`50302` 保留未用。

**例外：**

- `POST /api/chat` 成功为 AI SDK SSE 流，非 JSON 信封；其 400 仍走信封
- RSC 直调 `store` 不经 HTTP，无需信封

---

## 应做与不应做

**应做**

- 改动前对齐相邻文件习惯
- 新功能先判断落点
- 冲突时先询问再改
- 新增函数/方法补基本说明注释

**不应做**

- 多职责堆单文件或过度抽象
- 未要求时 commit / push
- 覆盖更细规范
- 默认沿用冲突的项目命名
- 业务函数无说明注释
