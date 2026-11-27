# BORED // 人类迷惑行为鉴定所

**点一下，猜一个每天都见、但从没认真想过的问题；猜完把同一题甩给朋友。**

A 30-second browser extension game: get a random "why is it like that?" card, guess the real reason from three tempting options, get a one-line plot twist first and evidence second — then throw the same question at a friend, who answers it on a web page without installing anything.

<p align="center">
  <img src="screenshots/popup-question.png" width="300" alt="插件问题态">
  <img src="screenshots/popup-revealed.png" width="300" alt="插件揭晓态">
</p>

## 玩法（30–60 秒）

1. 点击工具栏图标，直接开一题（CASE 档案编号）；
2. 三个解释里选一个最愿意相信的；
3. 揭晓：先一句反转钩子打脸，再给 120–200 字证据和可核查来源；
4. 「把这题甩给朋友」→ 复制拱火文案 → 朋友在手机浏览器直接作答，**无需安装**；
5. 朋友答完看到双方选择，可以继续甩给下一个人。

## 边界（产品红线）

- 插件权限**只有 `storage`**：仅在本机记住看过哪些题，数据不上传；
- 无后台、无账号、无数据库、无远程统计、无 AI API、无远程字体/脚本；
- 挑战链接只含 `p`（题号）、`a`（发送者选择）、`v`（内容版本），无身份信息；
- 触发方式：只有点击图标，不自动弹出、不接管新标签页（见 `docs/trigger-rules.md`）。

## 安装（开发者模式）

1. 从 [Releases](../../releases) 下载 `bored-extension-vX.Y.Z.zip` 并解压；
2. 打开 `chrome://extensions`（Edge：`edge://extensions`）；
3. 开启「开发者模式」→「加载已解压的扩展程序」→ 选择解压出的文件夹；
4. 工具栏点击图标即玩。卸载即删，不留任何东西。

## 手机挑战网页

分享文案里的链接指向 `https://pingyeai.cn/bored`（源码在 `src/web/`，任何静态托管都可部署）。

## 本地开发

```bash
npm test        # node:test 全部测试（内容 schema / 挑战链接 / 随机 / 状态 / 安全审计）
npm run build   # 校验题卡并产出 dist/extension 与 dist/web（只发布 approved 内容）
npm run package # dist/extension → ZIP + SHA-256
npm run icons   # 由像素矩阵重新生成图标与角色 PNG
npm run serve   # 本地静态预览（验收网页/弹窗页面）
```

- 无任何第三方 npm 依赖：Node 内置脚本 + 原生 HTML/CSS/ES Modules；
- 题卡数据契约见 `docs/cards-schema.md`；挑战链接协议见 `docs/version-map.md`；
- CI 在每次 push/PR 上运行测试、构建与权限审计（`.github/workflows/ci.yml`）。

## 仓库结构

```text
src/core/        共享逻辑：题卡校验 / 挑战链接 / 随机选题 / 状态适配
src/extension/   Manifest V3 插件（manifest + popup 三件套）
src/web/         手机挑战网页
assets/          手绘像素角色、图标、子集化像素字体（OFL）
scripts/         构建 / 打包 / 图标生成 / 本地预览（零依赖）
tests/           node:test 单元测试 + 安全审计测试
design/          界面设计源稿（HTML/CSS）
```

## License

代码 [MIT](LICENSE)；字体 [Fusion Pixel（SIL OFL 1.1）](NOTICE.md)；其余素材为项目原创。
