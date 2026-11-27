# Bored 触发规则（整改任务 11）

## 唯一触发方式

**用户点击工具栏图标** → 打开弹窗出题。仅此一条。

## 明确禁止（与本实现一致）

- ❌ 自动弹出（无 background service worker，技术上不存在自动触发路径）
- ❌ 监听空闲状态（无 `idle` 权限与 API 调用）
- ❌ 接管启动页 / 新标签页（无 `chrome_url_overrides`）
- ❌ 读取页面或标签页（无 `tabs` / `activeTab` / `scripting` 权限，审计测试持续断言）
- ❌ 任何新增权限

## 快捷键

本轮不加。若封闭测试 7 天重复打开达标，另写任务清单评估 `Alt+Shift+B`（涉及 `commands` 权限，需单独批准）。

## 图标提示

Manifest `action.default_title` = 「无聊就点我」（悬停提示，无任何行为）。
