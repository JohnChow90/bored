// 任务 21：最小构建脚本（开发计划 §十）。
// 只做四件事：校验题卡数据 → 只发布 approved 内容 → 复制共享模块 → 校验 Manifest 与权限白名单。
// 任一必需文件缺失 / 校验失败 → 非零退出，构建失败。

import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCardSet, loadApprovedCards } from '../src/core/cards.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const PACKAGE = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

const REQUIRED_FILES = [
  'src/cards.json',
  'src/core/cards.js',
  'src/core/challenge.js',
  'src/core/random.js',
  'src/core/state.js',
  'src/extension/manifest.json',
  'src/extension/popup.html',
  'src/extension/popup.css',
  'src/extension/popup.js',
  'src/web/index.html',
  'src/web/styles.css',
  'src/web/app.js',
  'src/web/privacy.html',
  'assets/icons/icon16.png',
  'assets/icons/icon32.png',
  'assets/icons/icon48.png',
  'assets/icons/icon128.png',
  'assets/fonts/bored-pixel.woff2',
  'assets/fonts/OFL-fusion-pixel.txt',
  'assets/pixel/char-ask.png',
  'assets/pixel/char-doubt.png',
  'assets/pixel/char-fail.png',
  'assets/pixel/char-win.png',
  'assets/pixel/icon-share.svg',
  'assets/pixel/icon-source.svg',
  'assets/pixel/icon-back.svg',
  'assets/pixel/icon-next.svg',
];

function fail(message) {
  console.error(`❌ 构建失败：${message}`);
  process.exit(1);
}

// 1. 必需文件存在性
const missing = REQUIRED_FILES.filter(rel => !existsSync(join(ROOT, rel)));
if (missing.length > 0) fail(`缺少必需文件：\n  - ${missing.join('\n  - ')}`);

// 2. 校验题卡数据并只发布 approved
const rawData = readFileSync(join(ROOT, 'src/cards.json'), 'utf8');
let data;
try {
  data = JSON.parse(rawData);
} catch (err) {
  fail(`cards.json 不是合法 JSON：${err.message}`);
}
const errors = validateCardSet(data, { expectedTotal: 12, requiredApproved: 9 });
if (errors.length > 0) fail(`题卡校验未通过：\n  - ${errors.join('\n  - ')}`);
const approved = loadApprovedCards(data);
const publishedCards = { version: data.version, cards: approved };

// 3. 读取源文件
const read = rel => readFileSync(join(ROOT, rel));
const CORE_MODULES = ['cards.js', 'challenge.js', 'random.js', 'state.js'];

// 共享视觉资产（v0.2）：子集像素字体 + 像素角色 + 图标，两端产物各带一份
const SHARED_ASSETS = {
  'fonts/bored-pixel.woff2': 'assets/fonts/bored-pixel.woff2',
  'fonts/OFL-fusion-pixel.txt': 'assets/fonts/OFL-fusion-pixel.txt',
  'pixel/char-ask.png': 'assets/pixel/char-ask.png',
  'pixel/char-doubt.png': 'assets/pixel/char-doubt.png',
  'pixel/char-fail.png': 'assets/pixel/char-fail.png',
  'pixel/char-win.png': 'assets/pixel/char-win.png',
  'pixel/icon-share.svg': 'assets/pixel/icon-share.svg',
  'pixel/icon-source.svg': 'assets/pixel/icon-source.svg',
  'pixel/icon-back.svg': 'assets/pixel/icon-back.svg',
  'pixel/icon-next.svg': 'assets/pixel/icon-next.svg',
};
const sharedEntries = Object.fromEntries(
  Object.entries(SHARED_ASSETS).map(([rel, src]) => [rel, read(src)]),
);

const extensionFiles = {
  'manifest.json': read('src/extension/manifest.json'),
  'popup.html': read('src/extension/popup.html'),
  'popup.css': read('src/extension/popup.css'),
  'popup.js': read('src/extension/popup.js'),
  'cards.json': Buffer.from(JSON.stringify(publishedCards, null, 2) + '\n', 'utf8'),
  ...Object.fromEntries(CORE_MODULES.map(name => [`core/${name}`, read(`src/core/${name}`)])),
  'icons/icon16.png': read('assets/icons/icon16.png'),
  'icons/icon32.png': read('assets/icons/icon32.png'),
  'icons/icon48.png': read('assets/icons/icon48.png'),
  'icons/icon128.png': read('assets/icons/icon128.png'),
  ...sharedEntries,
};

const webFiles = {
  'index.html': read('src/web/index.html'),
  'privacy.html': read('src/web/privacy.html'),
  'styles.css': read('src/web/styles.css'),
  'app.js': read('src/web/app.js'),
  'cards.json': Buffer.from(JSON.stringify(publishedCards, null, 2) + '\n', 'utf8'),
  ...Object.fromEntries(CORE_MODULES.map(name => [`core/${name}`, read(`src/core/${name}`)])),
  ...sharedEntries,
};

// 4. 校验 Manifest JSON 与权限白名单
let manifest;
try {
  manifest = JSON.parse(extensionFiles['manifest.json'].toString('utf8'));
} catch (err) {
  fail(`manifest.json 不是合法 JSON：${err.message}`);
}
if (manifest.manifest_version !== 3) fail('manifest_version 必须为 3');
const allowedPermissions = ['storage'];
const permissions = manifest.permissions || [];
const illegal = permissions.filter(p => !allowedPermissions.includes(p));
if (illegal.length > 0) fail(`权限白名单外出现：${illegal.join(', ')}（只允许 storage）`);
if (permissions.length !== allowedPermissions.length) fail(`权限必须恰好为 ${JSON.stringify(allowedPermissions)}`);
const forbiddenKeys = ['host_permissions', 'content_scripts', 'background', 'web_accessible_resources', 'optional_permissions', 'devtools_page'];
const presentForbidden = forbiddenKeys.filter(key => key in manifest);
if (presentForbidden.length > 0) fail(`manifest 出现禁止字段：${presentForbidden.join(', ')}`);

// 5. 清空并写出 dist
rmSync(DIST, { recursive: true, force: true });
for (const base of ['extension', 'web']) mkdirSync(join(DIST, base), { recursive: true });
for (const [rel, content] of Object.entries(extensionFiles)) {
  const target = join(DIST, 'extension', rel);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}
for (const [rel, content] of Object.entries(webFiles)) {
  const target = join(DIST, 'web', rel);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

const manifestFiles = [
  ...Object.keys(extensionFiles).map(rel => `dist/extension/${rel}`),
  ...Object.keys(webFiles).map(rel => `dist/web/${rel}`),
];
writeFileSync(
  join(DIST, 'build-report.json'),
  JSON.stringify({
    builtAt: 'reproducible-build',
    packageVersion: PACKAGE.version,
    contentVersion: data.version,
    version: data.version,
    approvedCards: approved.length,
    draftCards: data.cards.length - approved.length,
    files: manifestFiles,
  }, null, 2) + '\n',
);

console.log(`✅ 构建完成：version=${data.version}，approved=${approved.length}/${data.cards.length}`);
console.log(`   dist/extension ${Object.keys(extensionFiles).length} 个文件；dist/web ${Object.keys(webFiles).length} 个文件`);
console.log(`   权限：${JSON.stringify(permissions)}`);
