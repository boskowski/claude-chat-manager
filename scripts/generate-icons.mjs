import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve } from 'node:path';

// Pure-Node RGBA PNG encoder with anti-aliased warm terracotta Chat Manager emblem.
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = size <= 48 ? 6 : 4;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = (x + (sx + 0.5) / samples) / size;
          const v = (y + (sy + 0.5) / samples) / size;
          const cx = u - 0.5;
          const cy = v - 0.5;

          const dOuter = sdRoundedBox(cx, cy, 0.46, 0.46, 0.22);
          if (dOuter > 0) continue;

          // Warm terracotta -> deep clay diagonal gradient
          const t = clamp(u * 0.55 + v * 0.65, 0, 1);
          let r = mix(217, 154, t);
          let g = mix(119, 62, t);
          let b = mix(87, 38, t);

          // Soft warm amber top-left highlight
          const glow = clamp(1 - Math.hypot(u - 0.24, v - 0.2) * 1.45, 0, 1);
          r = mix(r, 245, glow * 0.35);
          g = mix(g, 184, glow * 0.35);
          b = mix(b, 140, glow * 0.35);

          // Subtle inner rim
          if (dOuter > -0.025) {
            r = mix(r, 255, 0.16);
            g = mix(g, 255, 0.16);
            b = mix(b, 255, 0.16);
          }

          // Primary chat bubble (warm parchment card + bottom-left tail)
          const inBubbleBody = sdRoundedBox(cx + 0.025, cy + 0.065, 0.295, 0.215, 0.085) <= 0;
          const inBubbleTail = pointInTriangle(
            cx,
            cy,
            -0.235,
            0.11,
            -0.085,
            0.14,
            -0.255,
            0.285,
          );
          const inBubble = inBubbleBody || inBubbleTail;

          // Circular search badge in bottom-right corner
          const badgeCx = 0.205;
          const badgeCy = 0.195;
          const distBadge = Math.hypot(cx - badgeCx, cy - badgeCy);
          const inBadgeBg = distBadge <= 0.178;
          const inBadgeOutline = distBadge > 0.158 && distBadge <= 0.178;

          const lensCx = badgeCx - 0.022;
          const lensCy = badgeCy - 0.022;
          const distLens = Math.hypot(cx - lensCx, cy - lensCy);
          const inLensRim = distLens >= 0.048 && distLens <= 0.078;
          const inHandle =
            sdSegment(cx, cy, lensCx + 0.052, lensCy + 0.052, badgeCx + 0.092, badgeCy + 0.092) <=
            0.021;

          if (inBubble) {
            r = 253;
            g = 249;
            b = 244;

            const bar1 = sdRoundedBox(cx + 0.035, cy + 0.145, 0.17, 0.027, 0.025) <= 0;
            const bar2 = sdRoundedBox(cx + 0.035, cy + 0.065, 0.17, 0.027, 0.025) <= 0;
            const bar3 = sdRoundedBox(cx + 0.08, cy - 0.015, 0.125, 0.027, 0.025) <= 0;
            if (bar1 || bar2 || bar3) {
              r = 179;
              g = 77;
              b = 45;
            }
          }

          if (inBadgeBg) {
            r = 35;
            g = 26;
            b = 22;
            if (inBadgeOutline) {
              r = 244;
              g = 178;
              b = 145;
            }
            if (inLensRim || inHandle) {
              r = 255;
              g = 251;
              b = 245;
            }
          }

          rAcc += r;
          gAcc += g;
          bAcc += b;
          aAcc += 255;
        }
      }

      const n = samples * samples;
      const alpha = Math.round(aAcc / n);
      const idx = (y * size + x) * 4;
      if (alpha > 0) {
        const covered = aAcc / 255;
        rgba[idx] = clamp(Math.round(rAcc / covered), 0, 255);
        rgba[idx + 1] = clamp(Math.round(gAcc / covered), 0, 255);
        rgba[idx + 2] = clamp(Math.round(bAcc / covered), 0, 255);
        rgba[idx + 3] = alpha;
      }
    }
  }

  return encodePng(size, size, rgba);
}

const iconDir = resolve(process.cwd(), 'public/icons');
mkdirSync(iconDir, { recursive: true });

for (const size of [16, 48, 128]) {
  const png = renderIcon(size);
  const outPath = resolve(iconDir, `icon-${size}.png`);
  writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${size}x${size}, ${png.length} bytes)`);
}
