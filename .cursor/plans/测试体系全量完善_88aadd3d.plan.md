---
name: 测试体系全量完善
overview: 补齐测试基础设施（DOM 环境、覆盖率、共用测试工具），按优先级补全服务端、客户端和组件测试，再接入 pre-push 钩子与 GitHub Actions，让测试在推送和 PR 时自动执行。
todos:
  - id: infra
    content: 安装 jsdom / Testing Library / coverage-v8，vitest.config.mts 拆 node 与 dom 两个 project，新增 test/setup-dom.ts 与 test/helpers（memory-db、render、api）
    status: pending
  - id: scripts
    content: package.json 新增 test:watch / test:coverage / test:knowledge / typecheck / test:all，并清理现有 tsc 错误
    status: pending
  - id: py-infra
    content: knowledge-engine 加 pytest-cov，把 client fixture 移到 conftest.py（继续用真实 embedding 模型）
    status: pending
  - id: baseline
    content: 跑覆盖率基线并把首版门槛写入 vitest 与 pytest 配置
    status: pending
  - id: ci
    content: 新增 .husky/pre-push（typecheck + vitest + pytest，没装 uv 时跳过 pytest）与 .github/workflows/ci.yml（web + knowledge 两个 job，缓存 fastembed 模型）
    status: pending
  - id: p0-skills
    content: 补 src/lib/skills 及 server/ 全部测试（意图阈值、手动激活、伴随激活、去重、目录提示）
    status: pending
  - id: p0-chat
    content: 补 api/chat/_server 主链路测试（parse-request、sanitize、loop-guard、select-model、stream-chat、handle-post）
    status: pending
  - id: p0-chats-knowledge
    content: 补 api/chats store 与 handle-*、api/knowledge 各 handler（40906 / 40407 / 50303）
    status: pending
  - id: p0-misc
    content: 补 geo、docs、lib/server、lib/db 测试，并按覆盖率报告补 images / studio / workflow 分支
    status: pending
  - id: p1-client
    content: 补 lib/client、AuxiliaryPanel store 与有逻辑的 Hook 测试
    status: pending
  - id: p1-components
    content: 补 theme / ModeSwitch / FileCard / Sidebar / 知识库组件 / ChatSettingsModal / ChatManageList 组件测试
    status: pending
  - id: p2-python
    content: 拆分 test_engine.py 并补 chunking / fulltext / vector_store / search / entries / config 测试
    status: pending
  - id: thresholds
    content: 按目录提高覆盖率门槛至目标值
    status: pending
  - id: docs
    content: AGENTS.md 新增「测试」小节，README 同步开发命令
    status: pending
isProject: false
---

# 测试体系全量完善

## 目标与范围

- 测试层：单元测试、服务端集成测试（`handle-*` 加内存 SQLite）、组件和 Hook 测试（jsdom + Testing Library）、覆盖率门槛。不做端到端测试。
- 执行时机：本地 pre-push 钩子，以及 GitHub Actions 在 push 和 PR 时运行（仓库在 `github.com/vsdeeper/fanyu-agent`）。
- pre-commit 维持现状，只跑 lint-staged。

```mermaid
flowchart LR
  devCommit[git commit] --> preCommit["pre-commit: lint-staged"]
  devPush[git push] --> prePush["pre-push: typecheck + vitest + pytest"]
  prePush --> remote[GitHub]
  remote --> ciWeb["CI web: lint + typecheck + vitest coverage"]
  remote --> ciKnowledge["CI knowledge: pytest coverage"]
```

## 一、基础设施

**依赖**（devDependencies）：`jsdom`、`@testing-library/react`、`@testing-library/user-event`、`@testing-library/jest-dom`、`@vitest/coverage-v8`。只有 JSX 转换出问题时才补 `@vitejs/plugin-react`。

**[vitest.config.mts](vitest.config.mts)** 拆成两个 project：

- `node`：现有的 `src/**/*.test.ts` 和 `scripts/**/*.test.mjs`，环境保持 `node`。
- `dom`：`src/**/*.test.tsx`，环境 `jsdom`，`setupFiles: ['test/setup-dom.ts']`。Hook 测试也用 `.test.tsx`，方便写 `renderHook` 的 wrapper。
- `coverage`：provider 用 `v8`，统计 `src/**/*.{ts,tsx}`。排除 `**/*.test.*`、`**/types.ts`、只做再导出的 `index.ts`、`page.tsx` / `layout.tsx`、`route.ts` 薄壳和 `src/lib/db/schema.ts`。

**共用测试工具**放在仓库根目录 `test/`（不在 `src` 下，不影响分层约定）：

- `test/setup-dom.ts`：jest-dom 断言、每个用例后 `cleanup`，并补上 antd 依赖的 `matchMedia`、`ResizeObserver`、`getComputedStyle`。
- `test/helpers/memory-db.ts`：建 `:memory:` 的 better-sqlite3，用 `drizzle/` 目录跑真实迁移，返回 `getDb`。用来替代 [job-store.test.ts](src/app/api/studio/_server/job-store.test.ts) 里手写的 `CREATE TABLE`，保证表结构和线上一致。
- `test/helpers/render.tsx`：用 antd `ConfigProvider` + `App` + `ThemeProvider` 包裹后再 render，组件里的 `App.useApp()` 才能用。
- `test/helpers/api.ts`：调用 `handle-*` 后解析 `{ code, message, data }` 信封的断言工具，以及基于 `vi.stubGlobal('fetch')` 的上游 mock。
- 模型调用统一用 `ai/test` 的 `MockLanguageModelV*`，不打真实供应商接口。

**脚本**（[package.json](package.json)）：

- `test`：`vitest run`（保持）
- `test:watch`：`vitest`
- `test:coverage`：`vitest run --coverage`
- `test:knowledge`：`uv run --directory knowledge-engine pytest`
- `typecheck`：`tsc --noEmit`。先跑一遍，把现有类型错误清掉。
- `test:all`：`pnpm typecheck && pnpm test && pnpm test:knowledge`

**Python**（[knowledge-engine/pyproject.toml](knowledge-engine/pyproject.toml)）：dev 组加 `pytest-cov`。新增 `tests/conftest.py`，把 `client` fixture 移进来。测试继续用真实的 `bge-small-zh-v1.5` 模型，不换成假向量：现有用例直接验证检索效果（如「宋朝经济」靠向量相似度命中「宋代商业」），换成假向量就测不了东西了。真实模型也不慢，本机实测 10 个用例 2 秒，加上 `uv run` 启动约 3 秒；模型只在第一次运行时下载约 100MB 到 `knowledge-engine/.cache/fastembed`。

## 二、补测试清单（按优先级）

测试文件和被测文件放在同一目录（`foo.ts` 配 `foo.test.ts`），与现有习惯一致。

**P0：服务端核心**

- `src/lib/skills`：`parse-tokens`、`format-tag-label`、`summaries`；`server/` 下的 `match-intent`（High / Medium / Low 三档阈值、sticky 短追问降低阈值）、`resolve-turn`（手动 `/<id>` 跳过阈值、`coActivateWith` 伴随激活、取并集、`userInvocable: false` 不识别 `/<id>`）、`expand`（已激活 skill 只保留 `【Skill：name】`）、`catalog-prompt`（区分可调用和知识库类 skill，不含指令正文）、`registry`。
- `src/app/api/chat/_server`：`parse-request`、`sanitize-messages`、`loop-guard`、`select-model`、`request-settings`、`title` / `generate-title`；`stream-chat` 用 mock 模型，断言传的是 `instructions` 而不是 `system`、方舟带 `store: false`、`stopWhen` 的步数上限、历史 reasoning 只在入参里被 prune；`handle-post` 断言 400 走信封、成功返回 SSE 流。
- `src/app/api/chats/_server`：`store` 接 `memory-db`，测列表、新建、读取、删除，以及 UIMessage JSON 原样往返、落盘不被 prune；`handle-chats`、`handle-chat-by-id`（404 返回 `40401`）、`handle-batch-delete`。
- `src/app/api/knowledge/_server`：`parse-request`、`present`、`client`（mock fetch，引擎没启动时返回 `50303`）、`handle-entries`（条目改过时返回 `40906`，确认后覆盖）、`handle-entry`（`40407`）、`handle-search`、`serve-asset`（防路径穿越）。
- `src/app/api/geo/_server`：`parse-request`、`regeo`（未填高德 Key 时失败、上游失败返回 `50201`）、`handle-regeo`。
- `src/app/api/docs/_server`：`assets`、`serve-asset`。
- `src/lib/server`：`api-response`（`jsonOk` / `jsonFail` / `readApiData`）、`stop-on-signal`；`src/lib/db`：`paths`，`client` 在临时目录上跑迁移并锁定数据目录。
- images、studio、workflow 中已有测试的域：按覆盖率报告补未覆盖的分支，不预先列文件。

**P1：浏览器侧逻辑**

- `src/lib/client`：`api-client`（`code !== 0` 时抛错）、`upload-items`、`user-location`。
- `src/app/chat/_components/AuxiliaryPanel/store.ts`。
- 共 29 个 `hooks/use*.ts`，先测有分支和副作用的：`useKnowledgeLanding`、`useKnowledgeEntryDetail`、`useChatManageList`，以及各工作室任务列表的 Hook。纯转发的 Hook 不测。

**P1：组件**

- `src/components/theme`：light、dark、system 三态循环，`fanyu-theme` 写 localStorage、`fanyu-theme-resolved` 写 cookie，system 模式监听 `matchMedia` 的 change。
- `ModeSwitch`、`FileCard`、`Sidebar`。
- 知识库页：`KnowledgeEntryItem`、`KnowledgeEntryDrawer`、`KnowledgeEntryEditDrawer`（表单校验、说明放在 `tooltip` 里、确认覆盖弹窗）。
- 对话页：`ChatSettingsModal` 的表单、`ChatManageList` 的批量删除确认。
- 原则：只测交互和条件渲染，不做快照测试。

**P2：知识库引擎**

- 把 [test_engine.py](knowledge-engine/tests/test_engine.py) 按模块拆开：`test_chunking`、`test_fulltext`（jieba 分词）、`test_vector_store`（sqlite-vec）、`test_search`（混合检索排序）、`test_entries`、`test_config`（数据目录锁定）、`test_api`。

## 三、覆盖率门槛

- 先在补测试前跑一次 `test:coverage` 记下基线。第一版门槛设成略低于基线，保证 CI 立刻能过。
- P0 和 P1 完成后，按目录分别提高门槛（Vitest `thresholds` 支持按 glob 配置）：
  - `src/lib/**`、`src/app/api/**/_server/**`、`src/app/api/**/_shared/**`：lines / functions 80%，branches 70%。
  - `src/app/**/_components/**`、`src/components/**`：lines 60%。
  - 全局：lines 70%。
- Python：`--cov=app --cov-fail-under=80`。
- `/coverage` 已经在 `.gitignore` 里。

## 四、执行时机

**pre-push**：新增 `.husky/pre-push`，每次推送都跑 `typecheck`、全量 vitest 和全量 pytest，预计合计半分钟以内，主要时间花在 `tsc` 上。

- pytest 只要约 3 秒，不按「是否改了 `knowledge-engine/`」做判断，每次都跑。
- 本机没装 uv 时跳过 pytest 并打印提示，交给 CI 把关。
- 不跑覆盖率和全量 `eslint .`（提交时 lint-staged 已检查改动文件），也不跑 `next build`，这些交给 CI。
- 急着推时可用 `git push --no-verify` 跳过，CI 仍会运行。
- 实施时实测 `tsc --noEmit` 耗时，太慢再考虑从 pre-push 移到只在 CI 跑。

```sh
pnpm typecheck
pnpm test
if command -v uv >/dev/null 2>&1; then
  pnpm test:knowledge
else
  echo "未安装 uv，跳过知识库引擎测试（CI 会运行）"
fi
```

**GitHub Actions**：新增 `.github/workflows/ci.yml`，在 push 和 pull_request 时触发，两个 job 并行：

- `web`：ubuntu、`pnpm/action-setup`、Node 22，`pnpm install --frozen-lockfile`，然后 `lint`、`typecheck`、`test:coverage`，上传 coverage 产物。需要确认 better-sqlite3 的原生二进制在 CI 能装上（检查 [pnpm-workspace.yaml](pnpm-workspace.yaml) 和 `onlyBuiltDependencies`，必要时加入白名单）。
- `knowledge`：依赖都有 Linux 安装包，不需要编译。`uv.lock` 锁定版本，`.python-version` 为 3.14，由 uv 自动安装；`onnxruntime` 1.31.1 有 `cp314-manylinux_x86_64` wheel，`sqlite-vec` 0.1.9 有 `manylinux_x86_64` wheel。

```yaml
knowledge:
  runs-on: ubuntu-latest
  defaults:
    run:
      working-directory: knowledge-engine
  steps:
    - uses: actions/checkout@v4
    - uses: astral-sh/setup-uv@v6
      with:
        enable-cache: true
    - uses: actions/cache@v4
      with:
        path: knowledge-engine/.cache/fastembed
        key: fastembed-bge-small-zh-v1.5
    - run: uv sync --frozen --group dev
    - run: uv run pytest --cov=app --cov-fail-under=80
```

- 用 `actions/cache` 缓存 fastembed 模型，避免每次从 Hugging Face 下载约 100MB，也避开网络或限流导致的偶发失败。
- 待首次运行确认：`app/db.py` 调用 `conn.enable_load_extension(True)` 加载 sqlite-vec，要求 Python 自带的 sqlite3 允许加载扩展。若 uv 装的 Python 在 Linux 上报 `AttributeError` 或 `not authorized`，改用 `actions/setup-python`。
  **文档**：[AGENTS.md](AGENTS.md) 加「测试」小节，写明测试文件放在哪、`.test.ts` 和 `.test.tsx` 分别跑在哪个环境、`test/` 工具目录、测试什么时候执行、`--no-verify` 的用法；开发命令里补上 `pnpm test` 和 `pnpm test:knowledge`。[README.md](README.md) 同步更新。

## 实施顺序

基础设施和脚本先合入（门槛设为基线），再分批补 P0、P1、P2 测试，每批提高一次门槛，最后接入 pre-push 和 CI。也可以让 CI 先上线，这样补测试的过程就有 CI 把关。
