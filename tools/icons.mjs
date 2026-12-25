// Minimalist custom PNG icons for Sand Frame (layered natural sand mountains + fine bubbles).
// Zero external dependencies; deterministic pure-Node rendering.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function mix(c1, c2, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(c1[0] + (c2[0] - c1[0]) * k),
    Math.round(c1[1] + (c2[1] - c1[1]) * k),
    Math.round(c1[2] + (c2[2] - c1[2]) * k)
  ];
}

function insideRoundedRect(u, v, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x1 - r, u));
  const cy = Math.max(y0 + r, Math.min(y1 - r, v));
  const dx = u - cx;
  const dy = v - cy;
  return dx * dx + dy * dy <= r * r;
}

const FRAME_OUTER = [207, 198, 183];
const FRAME_SHADOW = [180, 170, 155];
const LIQUID_TOP = [231, 237, 240];
const LIQUID_BOT = [208, 219, 225];
const SNOW = [236, 232, 223];
const ASH = [94, 99, 105];
const GOLD = [184, 149, 88];
const OCEAN = [31, 63, 84];
const WHITE = [255, 255, 255];

const BUBBLES = [
  { x: 0.30, y: 0.33, r: 0.032 },
  { x: 0.42, y: 0.28, r: 0.022 },
  { x: 0.54, y: 0.36, r: 0.028 },
  { x: 0.67, y: 0.30, r: 0.038 },
  { x: 0.75, y: 0.41, r: 0.019 }
];

function sample(u, v) {
  // Subtle rounded bezel covering full icon canvas nicely
  if (!insideRoundedRect(u, v, 0.08, 0.14, 0.92, 0.86, 0.07)) {
    return mix(FRAME_OUTER, FRAME_SHADOW, u * 0.5 + v * 0.5);
  }
  const t = (v - 0.14) / 0.72;
  let col = mix(LIQUID_TOP, LIQUID_BOT, t);

  // Layered abstract sand mountains
  const ySnow = 0.56 - Math.sin((u - 0.06) * Math.PI * 1.45) * 0.085 - Math.cos(u * Math.PI * 3.1) * 0.025;
  const yAsh = 0.62 - Math.sin((u + 0.12) * Math.PI * 1.35) * 0.075 - Math.sin(u * Math.PI * 4.2) * 0.018;
  const yGold = 0.68 - Math.sin((u - 0.22) * Math.PI * 1.55) * 0.065;
  const yOcean = 0.745 - Math.sin((u + 0.08) * Math.PI * 1.2) * 0.055;

  if (v >= yOcean) col = OCEAN;
  else if (v >= yGold) col = GOLD;
  else if (v >= yAsh) col = ASH;
  else if (v >= ySnow) col = SNOW;

  // Fine buoyant bubbles floating above the horizon
  for (const b of BUBBLES) {
    const dx = u - b.x;
    const dy = v - b.y;
    const d = Math.hypot(dx, dy);
    if (d <= b.r) {
      if (d > b.r * 0.78) {
        col = mix(col, OCEAN, 0.16);
      } else {
        col = mix(col, WHITE, 0.55);
      }
      const hx = u - (b.x - b.r * 0.28);
      const hy = v - (b.y - b.r * 0.28);
      if (Math.hypot(hx, hy) <= b.r * 0.28) {
        col = WHITE;
      }
    }
  }

  return col;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const v = (y + 0.5) / n;
    const rowOff = y * (n * 3 + 1) + 1;
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n;
      const [r, g, b] = sample(u, v);
      const off = rowOff + x * 3;
      data[off] = r;
      data[off + 1] = g;
      data[off + 2] = b;
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated icons/app-180.png, app-192.png, app-512.png');
