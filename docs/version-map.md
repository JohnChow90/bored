# Bored 版本映射表（整改任务 7）

> 自 2026-11-28 起统一：**包版本 = Manifest 版本 = ZIP 名称版本 = Git tag**；内容版本独立演进（改题面/文案才升）。公开发布版本：**0.3.0**（内容版本 3）。

| 产物 | 版本 | 说明 |
|---|---|---|
| package.json / manifest.json / ZIP 名 | **0.3.0** | 公开发布版；package/manifest/ZIP/tag/商店五处一致 |
| 内容版本（cards.json `version` / 链接 `v` 参数） | **3** | 简练直白文案轮；v=1/v=2 旧链接自动降级 |
| 构建报告 | dist/build-report.json | 同时记录 `packageVersion` 与 `contentVersion`，任何产物可回溯 |

历史口径（仅供回溯，不再使用）：v0.1 时代 package 0.1.0 + 内容版本 1；v0.2 时代 package 0.2.0 + 内容版本 2。

## 分享链接基址（2026-11-28 修订）

Vercel cleanUrls 下 `/bored`（无尾斜杠）能出 HTML，但页面相对资源（app.js / cards.json / 样式）会解析到站点根导致 404。因此分享基址定为 **`https://pingyeai.cn/bored/`**（带尾斜杠，query 保留）；挑战网页的相对引用在该形式下全部正确解析。
