// Generates RASTI BOOST branding assets (PNG + ICO) without any dependency.
// Usage: node scripts/gen-icons.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT = path.resolve("src-tauri/icons");
fs.mkdirSync(OUT, { recursive: true });

// ---------- tiny PNG encoder ----------
const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- vector-ish drawing with supersampling ----------
function mix(a, b, t) { return a + (b - a) * t; }
function lerpColor(c1, c2, t) {
  return [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
}
function inPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  const ax = Math.max(dx, 0), ay = Math.max(dy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(dx, dy), 0) - r;
}

// Sample a point in unit space [0,1]^2 and return [r,g,b,a] 0..255
const BOLT = [
  [0.585, 0.10], [0.28, 0.545], [0.475, 0.545], [0.395, 0.90],
  [0.735, 0.425], [0.535, 0.425], [0.635, 0.10],
];
function sample(u, v) {
  const d = sdRoundRect(u, v, 0.5, 0.5, 0.5, 0.5, 0.22);
  if (d > 0) return [0, 0, 0, 0];

  // background: diagonal gradient deep navy -> indigo -> violet
  const t = Math.min(1, Math.max(0, (u * 0.55 + v * 0.75)));
  let col;
  if (t < 0.5) col = lerpColor([9, 12, 28], [26, 24, 78], t / 0.5);
  else col = lerpColor([26, 24, 78], [76, 29, 149], (t - 0.5) / 0.5);

  // subtle glow top-left
  const gd = Math.hypot(u - 0.28, v - 0.24);
  const glow = Math.max(0, 1 - gd / 0.55) ** 2 * 0.55;
  col = lerpColor(col, [56, 189, 248], glow);

  // electric ring
  const ringR = 0.335;
  const rd = Math.abs(Math.hypot(u - 0.5, v - 0.5) - ringR);
  if (rd < 0.028) {
    const k = 1 - rd / 0.028;
    col = lerpColor(col, [125, 211, 252], k * 0.85);
  }

  // lightning bolt
  if (inPoly(u, v, BOLT)) {
    const bt = Math.min(1, Math.max(0, (v - 0.1) / 0.8));
    col = lerpColor([224, 242, 254], [129, 140, 248], bt);
  }

  // inner border highlight
  if (d > -0.012) {
    const k = 1 - (-d) / 0.012;
    col = lerpColor(col, [148, 163, 255], k * 0.45);
  }
  return [col[0], col[1], col[2], 255];
}

function render(size, ss = 3) {
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (x + (sx + 0.5) / ss) / size;
          const v = (y + (sy + 0.5) / ss) / size;
          const c = sample(u, v);
          r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3];
        }
      }
      const n = ss * ss;
      const alpha = a / n;
      const i = (y * size + x) * 4;
      if (alpha > 0) {
        buf[i] = Math.round(r / a);
        buf[i + 1] = Math.round(g / a);
        buf[i + 2] = Math.round(b / a);
        buf[i + 3] = Math.round(alpha);
      }
    }
  }
  return buf;
}

const sizes = { "32x32.png": 32, "128x128.png": 128, "128x128@2x.png": 256, "icon.png": 512, "Square150x150Logo.png": 150, "StoreLogo.png": 50 };
const pngCache = {};
for (const [name, size] of Object.entries(sizes)) {
  const png = encodePng(size, size, render(size));
  fs.writeFileSync(path.join(OUT, name), png);
  pngCache[size] = png;
  console.log("wrote", name, size);
}

// ---------- ICO (PNG-compressed entries) ----------
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const entries = icoSizes.map((s) => ({ s, data: s in pngCache ? pngCache[s] : encodePng(s, s, render(s)) }));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(entries.length, 4);
let offset = 6 + entries.length * 16;
const dir = [];
for (const e of entries) {
  const d = Buffer.alloc(16);
  d[0] = e.s >= 256 ? 0 : e.s;
  d[1] = e.s >= 256 ? 0 : e.s;
  d[2] = 0; d[3] = 0;
  d.writeUInt16LE(1, 4);
  d.writeUInt16LE(32, 6);
  d.writeUInt32LE(e.data.length, 8);
  d.writeUInt32LE(offset, 12);
  offset += e.data.length;
  dir.push(d);
}
fs.writeFileSync(path.join(OUT, "icon.ico"), Buffer.concat([header, ...dir, ...entries.map((e) => e.data)]));
console.log("wrote icon.ico");
