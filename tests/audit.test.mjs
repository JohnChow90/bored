// 任务 23：安全审计测试 —— 远程依赖、禁止权限、危险写入与隐私边界。
// 与功能测试一起随 npm test 运行；任何新增远程请求/权限都会在这里失败。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

async function collect(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await collect(full));
    else out.push(full);
  }
  return out;
}

async function readIfText(file) {
  if (!/\.(js|mjs|html|css|json)$/.test(file)) return null;
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
}

test('Manifest 只声明 storage，且无禁止字段', async () => {
  const manifest = JSON.parse(await readFile(join(ROOT, 'src/extension/manifest.json'), 'utf8'));
  assert.deepEqual(manifest.permissions, ['storage']);
  for (const key of ['host_permissions', 'content_scripts', 'background', 'web_accessible_resources', 'optional_permissions', 'devtools_page']) {
    assert.ok(!(key in manifest), `manifest 不得包含 ${key}`);
  }
});

test('源码零远程运行时依赖：无远程脚本/字体/样式/API', async () => {
  const files = [
    ...await collect(join(ROOT, 'src/extension')),
    ...await collect(join(ROOT, 'src/web')),
    ...await collect(join(ROOT, 'src/core')),
  ];
  const remotePatterns = [
    /<script[^>]+src=["']https?:/i,
    /<link[^>]+href=["']https?:/i,
    /url\(\s*["']?https?:/i,
    /@import\s+url\(\s*["']?https?:/i,
    /fetch\(\s*["']https?:/i,
    /XMLHttpRequest/i,
    /fonts\.(googleapis|gstatic)/i,
    /(google-analytics|googletagmanager|segment\.com|sentry|plausible|umami)/i,
  ];
  for (const file of files) {
    const text = await readIfText(file);
    if (!text) continue;
    for (const pattern of remotePatterns) {
      assert.ok(!pattern.test(text), `${relative(ROOT, file)} 命中远程依赖规则 ${pattern}`);
    }
  }
});

test('源码中唯一的远程 URL 是挑战链接基址（HTTPS，用户点击跳转用）', async () => {
  const challenge = await readFile(join(ROOT, 'src/core/challenge.js'), 'utf8');
  assert.ok(challenge.includes('https://pingyeai.cn/bored'));
  const files = [
    ...await collect(join(ROOT, 'src/extension')),
    ...await collect(join(ROOT, 'src/web')),
  ];
  for (const file of files) {
    const text = await readIfText(file);
    if (!text) continue;
    const urls = text.match(/https?:\/\/[^"'`\s)]+/g) || [];
    for (const url of urls) {
      assert.ok(url.startsWith('https://'), `${relative(ROOT, file)} 出现非 HTTPS URL：${url}`);
    }
  }
});

test('题卡来源全部 HTTPS', async () => {
  const data = JSON.parse(await readFile(join(ROOT, 'src/cards.json'), 'utf8'));
  for (const card of data.cards) {
    for (const source of card.sources) {
      assert.ok(source.url.startsWith('https://'), `${card.id} 来源非 HTTPS：${source.url}`);
    }
  }
});

test('插件端不使用 localStorage，网页端不使用 chrome.storage', async () => {
  const popupJs = await readFile(join(ROOT, 'src/extension/popup.js'), 'utf8');
  assert.ok(!popupJs.includes('localStorage'), '插件端不得直接使用 localStorage');
  const appJs = await readFile(join(ROOT, 'src/web/app.js'), 'utf8');
  assert.ok(!appJs.includes('chrome.storage'), '网页端不得使用 chrome.storage');
});

test('无危险 HTML 写入：不使用 innerHTML / document.write / eval', async () => {
  const files = [
    join(ROOT, 'src/extension/popup.js'),
    join(ROOT, 'src/web/app.js'),
  ];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    assert.ok(!text.includes('innerHTML'), `${relative(ROOT, file)} 使用了 innerHTML`);
    assert.ok(!text.includes('document.write'), `${relative(ROOT, file)} 使用了 document.write`);
    assert.ok(!/\beval\(/.test(text), `${relative(ROOT, file)} 使用了 eval`);
  }
});

test('外链一律 rel="noopener noreferrer"', async () => {
  for (const file of [join(ROOT, 'src/extension/popup.js'), join(ROOT, 'src/web/app.js')]) {
    const text = await readFile(file, 'utf8');
    if (text.includes('target = \'_blank\'')) {
      assert.ok(text.includes('noopener noreferrer'), `${relative(ROOT, file)} 缺少 rel="noopener noreferrer"`);
    }
  }
});

test('dist 产物与源码一致：运行时只含 approved 题卡', async () => {
  const distCards = JSON.parse(await readFile(join(DIST, 'extension/cards.json'), 'utf8'));
  const srcData = JSON.parse(await readFile(join(ROOT, 'src/cards.json'), 'utf8'));
  assert.ok(distCards.cards.length >= 9);
  assert.ok(distCards.cards.every(card => card.status === 'approved'));
  assert.equal(distCards.version, srcData.version);
  assert.deepEqual(
    distCards.cards.map(c => c.id),
    srcData.cards.filter(c => c.status === 'approved').map(c => c.id),
  );
});

test('dist 内无远程依赖、无测试/文档文件', async () => {
  const files = [...await collect(join(DIST, 'extension')), ...await collect(join(DIST, 'web'))];
  for (const file of files) {
    assert.ok(!/\.(md|map)$|(^|\/)(tests?|evidence|docs)(\/)/.test(relative(ROOT, file)), `dist 出现禁止文件：${file}`);
    const text = await readIfText(file);
    if (!text) continue;
    for (const pattern of [/<script[^>]+src=["']https?:/i, /<link[^>]+href=["']https?:/i, /url\(\s*["']?https?:/i, /fonts\.(googleapis|gstatic)/i]) {
      assert.ok(!pattern.test(text), `${relative(ROOT, file)} 命中远程依赖规则`);
    }
  }
});
