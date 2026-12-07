// One-off icon generator: dark rounded tile with blue layer glyph.
const fs = require("node:fs");
const zlib = require("node:zlib");

const S = 1024;
const OUT = 256;
const px = Buffer.alloc(S * S * 4);

function put(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= S || y >= S) return;
  const i = (y * S + x) * 4;
  px[i] = r;
  px[i + 1] = g;
  px[i + 2] = b;
  px[i + 3] = a;
}

function roundedRect(x0, y0, x1, y1, radius, color) {
  const [r, g, b, a] = color;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const dx = x < x0 + radius ? x0 + radius - x : x > x1 - 1 - radius ? x - (x1 - 1 - radius) : 0;
      const dy = y < y0 + radius ? y0 + radius - y : y > y1 - 1 - radius ? y - (y1 - 1 - radius) : 0;
      if (dx * dx + dy * dy <= radius * radius) put(x, y, r, g, b, a);
    }
  }
}

function diamond(cx, cy, hw, hh, color) {
  const [r, g, b, a] = color;
  for (let y = cy - hh; y <= cy + hh; y += 1) {
    for (let x = cx - hw; x <= cx + hw; x += 1) {
      if (Math.abs(x - cx) / hw + Math.abs(y - cy) / hh <= 1) put(x, y, r, g, b, a);
    }
  }
}

function segmentDistance(pxx, pyy, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = pxx - x1;
  const wy = pyy - y1;
  const len = vx * vx + vy * vy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / len));
  const dx = pxx - (x1 + t * vx);
  const dy = pyy - (y1 + t * vy);
  return Math.sqrt(dx * dx + dy * dy);
}

function chevron(cx, top, bottom, span, thickness, color) {
  const [r, g, b, a] = color;
  for (let y = top - thickness; y <= bottom + thickness; y += 1) {
    for (let x = cx - span - thickness; x <= cx + span + thickness; x += 1) {
      const d = Math.min(
        segmentDistance(x, y, cx - span, top, cx, bottom),
        segmentDistance(x, y, cx, bottom, cx + span, top)
      );
      if (d <= thickness / 2) put(x, y, r, g, b, a);
    }
  }
}

roundedRect(28, 28, 996, 996, 224, [43, 44, 51, 255]);
roundedRect(44, 44, 980, 980, 208, [21, 22, 26, 255]);
diamond(512, 380, 250, 135, [91, 157, 255, 255]);
chevron(512, 566, 666, 250, 52, [77, 141, 246, 255]);
chevron(512, 700, 800, 250, 52, [63, 124, 232, 255]);

const out = Buffer.alloc(OUT * OUT * 4);
const factor = S / OUT;
for (let y = 0; y < OUT; y += 1) {
  for (let x = 0; x < OUT; x += 1) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    let count = 0;
    for (let dy = 0; dy < factor; dy += 1) {
      for (let dx = 0; dx < factor; dx += 1) {
        const i = ((y * factor + dy) * S + (x * factor + dx)) * 4;
        const alpha = px[i + 3];
        r += px[i] * alpha;
        g += px[i + 1] * alpha;
        b += px[i + 2] * alpha;
        a += alpha;
        count += 1;
      }
    }
    const o = (y * OUT + x) * 4;
    if (a > 0) {
      out[o] = Math.round(r / a);
      out[o + 1] = Math.round(g / a);
      out[o + 2] = Math.round(b / a);
    }
    out[o + 3] = Math.round(a / count);
  }
}

const raw = Buffer.alloc(OUT * (OUT * 4 + 1));
for (let y = 0; y < OUT; y += 1) {
  raw[y * (OUT * 4 + 1)] = 0;
  out.copy(raw, y * (OUT * 4 + 1) + 1, y * OUT * 4, (y + 1) * OUT * 4);
}

const table = [];
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  table[n] = c >>> 0;
}
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OUT, 0);
ihdr.writeUInt32BE(OUT, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const png = Buffer.concat([
  signature,
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
fs.writeFileSync("icon.png", png);

const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header[6] = 0;
header[7] = 0;
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18);
fs.writeFileSync("icon.ico", Buffer.concat([header, png]));
console.log("icon.png", png.length, "bytes; icon.ico", 22 + png.length, "bytes");
