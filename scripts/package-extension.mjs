// 任务 22：扩展打包脚本（开发计划 §十）。
// dist/extension → ZIP（固定时间戳，可重复）→ SHA-256 校验文件。
// ZIP 内不得包含测试、草稿与文档类文件；包体必须 < 1MB。

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createZip } from './lib/zip.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST_EXTENSION = join(ROOT, 'dist', 'extension');

if (!existsSync(DIST_EXTENSION)) {
  console.error('❌ 打包失败：dist/extension 不存在，请先运行 npm run build');
  process.exit(1);
}

// 递归收集文件（相对路径用正斜杠，顺序稳定）
function collectFiles(dir) {
  const entries = readdirSync(dir).sort();
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...collectFiles(full));
    else files.push(full);
  }
  return files;
}

const allFiles = collectFiles(DIST_EXTENSION);

// macOS AppleDouble / Finder 元数据直接排除
const macArtifact = /(^|\/)\._|(^|\/)\.DS_Store$/;

// ZIP 内容白名单检查：测试、草稿、文档类文件不允许进入
const forbiddenPattern = /(^|\/)(tests?|evidence|docs)(\/|$)|\.md$|\.map$|~$/;
const offenders = allFiles
  .map(full => relative(DIST_EXTENSION, full))
  .filter(rel => !macArtifact.test(rel))
  .filter(rel => forbiddenPattern.test(rel));
if (offenders.length > 0) {
  console.error(`❌ 打包失败：ZIP 内出现禁止文件：\n  - ${offenders.join('\n  - ')}`);
  process.exit(1);
}

const packFiles = allFiles
  .map(full => relative(DIST_EXTENSION, full))
  .filter(rel => !macArtifact.test(rel))
  .sort();

const manifest = JSON.parse(readFileSync(join(DIST_EXTENSION, 'manifest.json'), 'utf8'));
const zipName = `bored-extension-v${manifest.version}.zip`;

const zip = createZip(packFiles.map(rel => ({
  name: rel.split('\\').join('/'),
  data: readFileSync(join(DIST_EXTENSION, rel)),
})));

if (zip.length >= 1024 * 1024) {
  console.error(`❌ 打包失败：包体 ${(zip.length / 1024).toFixed(1)}KB 超过 1MB 上限`);
  process.exit(1);
}

const zipPath = join(ROOT, 'dist', zipName);
writeFileSync(zipPath, zip);

const sha256 = createHash('sha256').update(zip).digest('hex');
writeFileSync(`${zipPath}.sha256`, `${sha256}  dist/${zipName}\n`);

console.log(`✅ 打包完成：dist/${zipName}`);
console.log(`   文件数：${packFiles.length}`);
console.log(`   包体：${(zip.length / 1024).toFixed(1)} KB`);
console.log(`   SHA-256：${sha256}`);
console.log(`   校验文件：dist/${zipName}.sha256`);
