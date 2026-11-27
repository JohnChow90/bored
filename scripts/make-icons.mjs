// 任务 8：v0.2 像素资产生成 —— 插件图标 + 鉴定官角色四态（提问/怀疑/翻车/猜对）。
// 全部像素矩阵为手绘原创，无第三方素材、无许可证依赖。零第三方依赖。
// 产物：assets/icons/icon{16,32,48,128}.png + assets/pixel/char-{ask,doubt,fail,win}.png

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matrixToPixels, nearestUpscale, encodePng } from './lib/png.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ICON_DIR = join(ROOT, 'assets', 'icons');
const PIXEL_DIR = join(ROOT, 'assets', 'pixel');

// 视觉 token（v0.2 palette）
const K = [11, 16, 38, 255];      // #0B1026 夜蓝（描边）
const C = [77, 217, 255, 255];    // #4DD9FF 电光青（身体）
const W = [246, 237, 200, 255];   // #F6EDC8 暖白（眼神高光）
const R = [255, 90, 107, 255];    // #FF5A6B 珊瑚红（天线球/腮红/汗滴）
const Y = [214, 255, 63, 255];    // #D6FF3F 荧光黄绿（星星）
const LEGEND = { k: K, c: C, w: W, r: R, y: Y, '.': [0, 0, 0, 0] };

// —— 16×16 鉴定官（圆身小生物，天线球）——
// ask：圆眼睁大、O 型嘴（提问态）
const ASK = [
  '................',
  '.......rr.......',
  '.......kk.......',
  '.kkkkkkkkkkkkkk.',
  'kcccccccccccccck',
  'kccwkkccccwkkcck',
  'kcckkkcccckkkcck',
  'kcckkkcccckkkcck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  'kcccccckkcccccck',
  'kcccccckkcccccck',
  'kcrrccccccccrrck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  '.kkkkkkkkkkkkkk.',
];

// doubt：左眼抬高、扁平嘴（怀疑态）
const DOUBT = [
  '................',
  '.......rr.......',
  '.......kk.......',
  '.kkkkkkkkkkkkkk.',
  'kcccccccccccccck',
  'kccwkkccccccccck',
  'kcckkkccccwkkcck',
  'kcckkkcccckkkcck',
  'kccccccccckkkcck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  'kcccckkkkkkcccck',
  'kcrrccccccccrrck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  '.kkkkkkkkkkkkkk.',
];

// fail：X 眼、波浪嘴、汗滴（翻车态）
const FAIL = [
  '................',
  '.......rr.......',
  '.......kk.......',
  '.kkkkkkkkkkkkkk.',
  'kcccccccccccccck',
  'kcckckcccckckcck',
  'k' + 'ccc' + 'k' + 'cccccc' + 'k' + 'ccc' + 'k', // X 眼中心行
  'kcckckcccckckcck',
  'kcccccccccccccck',
  'kccccccccccccrck',
  'kccckckckcccccck',
  'kcccckckckccccck',
  'kcrrccccccccrrck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  '.kkkkkkkkkkkkkk.',
];

// win：^^ 眼、大笑、星星（猜对态）
const WIN = [
  '................',
  '.......rr.......',
  '.......kk.......',
  '.kkkkkkkkkkkkkk.',
  'kccccccccccccyck',
  'k' + 'ccc' + 'k' + 'cccccc' + 'k' + 'cc' + 'y' + 'k', // ^ 眼峰值行
  'kcckckcccckckcck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  'kcccccccccccccck',
  'kccckkkkkkkkccck',
  'kcccckkkkkkcccck',
  'kcccccckkcccccck',
  'kcrrccccccccrrck',
  'kcccccccccccccck',
  '.kkkkkkkkkkkkkk.',
];

const STATES = { ask: ASK, doubt: DOUBT, fail: FAIL, win: WIN };

mkdirSync(ICON_DIR, { recursive: true });
mkdirSync(PIXEL_DIR, { recursive: true });

// 角色四态：原尺寸 16×16 输出，页面用 image-rendering:pixelated 放大
for (const [name, rows] of Object.entries(STATES)) {
  const { pixels } = matrixToPixels(rows, LEGEND); // 行宽断言在 matrixToPixels 内
  const png = encodePng(pixels, 16);
  writeFileSync(join(PIXEL_DIR, `char-${name}.png`), png);
  console.log(`char-${name}.png  ${png.length} bytes`);
}

// 插件图标：ask 态最近邻放大到 16/32/48/128（像素风整数倍缩放，保持硬边）
const { pixels: iconPx } = matrixToPixels(ASK, LEGEND);
for (const size of [16, 32, 48, 128]) {
  const factor = size / 16;
  const upscaled = nearestUpscale(iconPx, 16, 16, factor);
  const png = encodePng(upscaled, size);
  writeFileSync(join(ICON_DIR, `icon${size}.png`), png);
  console.log(`icon${size}.png  ${png.length} bytes`);
}

console.log('✅ v0.2 像素资产生成完成（原创手绘，无第三方许可依赖）');
