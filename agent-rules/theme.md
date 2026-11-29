---
description: 主题状态、持久化，以及布局必须用 antd Layout
alwaysApply: false
paths:
  - 'src/components/theme/**'
  - 'src/lib/theme/**'
  - 'src/components/ModeSwitch/**'
  - 'src/app/global.css'
---

# 主题系统

## 状态与配置

- UI 状态：`src/components/theme/` — `ThemeProvider` + `useThemeMode()`
  - `mode`：实际生效 `'light' | 'dark'`
  - `preference`：用户选择 `'light' | 'dark' | 'system'`
  - `setMode` / `toggle`：三态循环 light → dark → system → light
- 主题 token：`src/lib/theme/` — `appTheme` / `darkTheme`（`cssVar.prefix: 'fanyu'`）
- 切换按钮：`src/components/ModeSwitch/`，由 `HeaderActions` 放在各页顶栏右侧，后面是应用配置

## 持久化与 SSR

| 键                     | 存储         | 内容                                        |
| ---------------------- | ------------ | ------------------------------------------- |
| `fanyu-theme`          | localStorage | 偏好（可含 `'system'`）                     |
| `fanyu-theme-resolved` | cookie       | 解析后的 `'light' \| 'dark'`（SSR 防 FOUC） |

- `html[data-theme]` / `color-scheme` 永远写解析后的 light/dark
- `'system'` 用 `matchMedia` 实时解析；preference 为 system 时挂 `change` 监听
- 改键须同步：constants、`layout.tsx` 预挂载脚本、cookie 读写

## 样式与 Layout

- CSS Module 用 `--fanyu-*` 即可换肤；无 antd token 的自定义色在 `global.css` 的 `html[data-theme='dark']` 覆盖
- **布局壳必须用 antd `Layout`**（否则 `Layout.*` 组件级 token 不 flush）
