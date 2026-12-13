'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT_DIR = path.join(__dirname, '..', 'icons');
const SIZES = [16, 32, 48, 128];
const SS = 4;

const COLOR = {
  bgTop: [243, 170, 105],
  bgBottom: [209, 92, 52],
  page: [255, 252, 244],
  pageShadow: [61, 31, 15],
  ribbon: [187, 59, 26],
  line: [208, 190, 164],
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function mix(a, b, t) {
  const k = clamp01(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function roundRect(x0, y0, x1, y1, r) {
  return (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    if (x >= x0 + r && x <= x1 - r) return true;
    if (y >= y0 + r && y <= y1 - r) return true;
    const cx = x < x0 + r ? x0 + r : x1 - r;
    const cy = y < y0 + r ? y0 + r : y1 - r;
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  };
}

function polygon(points) {
  return (x, y) => {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i][0];
      const yi = points[i][1];
      const xj = points[j][0];
      const yj = points[j][1];
      const intersects = (yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersects) inside = !inside;
    }
    return inside;
  };
}

function buildLayers() {
  return [
    {
      test: roundRect(4, 4, 124, 124, 29),
      color: (x, y) => mix(COLOR.bgTop, COLOR.bgBottom, (y - 4) / 120),
      alpha: 1,
    },
    { test: roundRect(39, 30, 95, 106, 10), color: COLOR.pageShadow, alpha: 0.16 },
    { test: roundRect(36, 24, 92, 100, 10), color: COLOR.page, alpha: 1 },
    { test: polygon([[64, 24], [80, 24], [80, 58], [72, 51], [64, 58]]), color: COLOR.ribbon, alpha: 1 },
    { test: roundRect(44, 64, 72, 69, 2.5), color: COLOR.line, alpha: 1 },
    { test: roundRect(44, 76, 66, 81, 2.5), color: COLOR.line, alpha: 1 },
    { test: roundRect(44, 88, 58, 93, 2.5), color: COLOR.line, alpha: 1 },
  ];
}

function renderIcon(size) {
  const layers = buildLayers();
  const pixels = Buffer.alloc(size * size * 4);
  const scale = 128 / size;
  const samples = SS * SS;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) * scale;
          const y = (py + (sy + 0.5) / SS) * scale;
          let r = 0;
          let g = 0;
          let b = 0;
          let a = 0;
          for (const layer of layers) {
            if (!layer.test(x, y)) continue;
            const col = typeof layer.color === 'function' ? layer.color(x, y) : layer.color;
            const la = layer.alpha;
            const na = la + a * (1 - la);
            r = (col[0] * la + r * a * (1 - la)) / na;
            g = (col[1] * la + g * a * (1 - la)) / na;
            b = (col[2] * la + b * a * (1 - la)) / na;
            a = na;
          }
          sr += r * a;
          sg += g * a;
          sb += b * a;
          sa += a;
        }
      }
      const i = (py * size + px) * 4;
      if (sa > 0) {
        pixels[i] = Math.round(sr / sa);
        pixels[i + 1] = Math.round(sg / sa);
        pixels[i + 2] = Math.round(sb / sa);
        pixels[i + 3] = Math.round((sa / samples) * 255);
      }
    }
  }
  return pixels;
}

let crcTable = null;

function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePNG(size, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const file = path.join(OUT_DIR, 'icon' + size + '.png');
  fs.writeFileSync(file, encodePNG(size, renderIcon(size)));
  console.log('wrote', path.relative(path.join(__dirname, '..'), file));
}
