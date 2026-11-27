// 共享最小 PNG 编码器（RGBA / 8bit / 无过滤），供图标与像素资产脚本使用。
import { deflateSync } from 'node:zlib';

export function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function encodePng(pixels, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type: RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// 字符像素矩阵 → RGBA。legend: 字符 → [r,g,b,a]；'.'=透明。
export function matrixToPixels(rows, legend) {
  const h = rows.length;
  const w = rows[0].length;
  for (const row of rows) {
    if (row.length !== w) throw new Error(`矩阵行宽不一致：${JSON.stringify(row)}（${row.length} ≠ ${w}）`);
  }
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const ch = rows[y][x];
      const color = legend[ch];
      const i = (y * w + x) * 4;
      if (!color) throw new Error(`未知像素字符：'${ch}'（row ${y}）`);
      px[i] = color[0]; px[i + 1] = color[1]; px[i + 2] = color[2]; px[i + 3] = color[3];
    }
  }
  return { pixels: px, width: w, height: h };
}

// 最近邻整数放大（像素风必须 nearest，不能抗锯齿）
export function nearestUpscale(src, srcW, srcH, factor) {
  const dst = new Uint8ClampedArray(srcW * factor * srcH * factor * 4);
  for (let y = 0; y < srcH * factor; y += 1) {
    for (let x = 0; x < srcW * factor; x += 1) {
      const si = (Math.floor(y / factor) * srcW + Math.floor(x / factor)) * 4;
      const di = (y * (srcW * factor) + x) * 4;
      dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = src[si + 3];
    }
  }
  return dst;
}
