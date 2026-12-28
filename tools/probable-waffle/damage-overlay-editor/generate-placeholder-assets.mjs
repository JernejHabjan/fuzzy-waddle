#!/usr/bin/env node
/**
 * Generates palette-matched pixel-art placeholder building damage decals and
 * looping FX animations into the `factions` sprite source tree.
 *
 * Output directory:
 *   libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage/
 *
 * Run:
 *   node tools/probable-waffle/damage-overlay-editor/generate-placeholder-assets.mjs
 * Then repack atlases:
 *   pnpm assets:generate
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const OUT_ROOT = path.join(
  REPO_ROOT,
  "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/effects/building-damage"
);

function createCanvas(width, height) {
  const data = new Uint8Array(width * height * 4);
  return {
    width,
    height,
    data,
    setPixel(x, y, rgba) {
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (ix < 0 || iy < 0 || ix >= width || iy >= height) return;
      const idx = (iy * width + ix) * 4;
      const [r, g, b, a = 255] = rgba;
      if (a === 0) return;
      if (a === 255 || data[idx + 3] === 0) {
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a;
        return;
      }
      // Alpha blend over existing pixel
      const srcA = a / 255;
      const dstA = data[idx + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      data[idx] = Math.round((r * srcA + data[idx] * dstA * (1 - srcA)) / outA);
      data[idx + 1] = Math.round((g * srcA + data[idx + 1] * dstA * (1 - srcA)) / outA);
      data[idx + 2] = Math.round((b * srcA + data[idx + 2] * dstA * (1 - srcA)) / outA);
      data[idx + 3] = Math.round(outA * 255);
    },
    drawLine(x0, y0, x1, y1, rgba, thickness = 1) {
      let ix0 = Math.round(x0);
      let iy0 = Math.round(y0);
      const ix1 = Math.round(x1);
      const iy1 = Math.round(y1);
      const dx = Math.abs(ix1 - ix0);
      const dy = Math.abs(iy1 - iy0);
      const sx = ix0 < ix1 ? 1 : -1;
      const sy = iy0 < iy1 ? 1 : -1;
      let err = dx - dy;
      while (true) {
        if (thickness <= 1) {
          this.setPixel(ix0, iy0, rgba);
        } else {
          const r = Math.floor(thickness / 2);
          for (let oy = -r; oy <= r; oy++) {
            for (let ox = -r; ox <= r; ox++) {
              if (ox * ox + oy * oy <= r * r + 0.5) {
                this.setPixel(ix0 + ox, iy0 + oy, rgba);
              }
            }
          }
        }
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 > -dy) {
          err -= dy;
          ix0 += sx;
        }
        if (e2 < dx) {
          err += dx;
          iy0 += sy;
        }
      }
    },
    fillEllipse(cx, cy, rx, ry, rgba) {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          if (nx * nx + ny * ny <= 1) {
            this.setPixel(x, y, rgba);
          }
        }
      }
    },
    fillPolygon(points, rgba) {
      const ys = points.map((p) => p[1]);
      const minY = Math.floor(Math.min(...ys));
      const maxY = Math.ceil(Math.max(...ys));
      for (let y = minY; y <= maxY; y++) {
        const xs = [];
        for (let i = 0; i < points.length; i++) {
          const [x1, y1] = points[i];
          const [x2, y2] = points[(i + 1) % points.length];
          if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
            xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
          }
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i < xs.length; i += 2) {
          if (i + 1 >= xs.length) break;
          for (let x = Math.ceil(xs[i]); x <= Math.floor(xs[i + 1]); x++) {
            this.setPixel(x, y, rgba);
          }
        }
      }
    }
  };
}

async function saveCanvas(relPath, canvas) {
  const fullPath = path.join(OUT_ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  await sharp(Buffer.from(canvas.data), {
    raw: { width: canvas.width, height: canvas.height, channels: 4 }
  })
    .png({ compressionLevel: 9 })
    .toFile(fullPath);
}

function drawPolyline(canvas, pts, rgba, thickness = 1) {
  for (let i = 0; i < pts.length - 1; i++) {
    canvas.drawLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], rgba, thickness);
  }
}

function offsetPts(pts, dx, dy) {
  return pts.map(([x, y]) => [x + dx, y + dy]);
}

// ============================================================================
// Palettes
// ============================================================================
const SANDSTONE = {
  deep: [44, 26, 14, 245],
  mid: [82, 50, 26, 230],
  rim: [232, 198, 140, 215],
  rimLight: [248, 224, 176, 225],
  stoneA: [196, 152, 96, 255],
  stoneB: [158, 114, 68, 255],
  stoneDark: [108, 72, 40, 255],
  shadow: [42, 26, 16, 130]
};

const FROSTSTONE = {
  deep: [14, 20, 32, 248],
  mid: [36, 48, 68, 230],
  rim: [132, 166, 204, 215],
  rimLight: [196, 226, 248, 225],
  stoneA: [88, 108, 134, 255],
  stoneB: [58, 74, 98, 255],
  stoneDark: [32, 42, 58, 255],
  shadow: [12, 18, 28, 140],
  emberCore: [255, 214, 102, 255],
  emberMid: [245, 114, 34, 240],
  emberGlow: [184, 48, 20, 170],
  frostCore: [216, 250, 255, 255],
  frostMid: [96, 214, 248, 240],
  frostGlow: [44, 132, 196, 170]
};

const TIMBER = {
  deep: [28, 16, 10, 248],
  mid: [66, 38, 20, 232],
  rim: [168, 118, 68, 225],
  rimLight: [204, 156, 98, 225],
  woodA: [132, 86, 46, 255],
  woodB: [94, 58, 30, 255],
  char: [26, 20, 18, 200],
  charSoft: [38, 28, 22, 125],
  shadow: [24, 14, 8, 135]
};

// ============================================================================
// Stone / Sandstone / Froststone generators
// ============================================================================
function makeCrackLeft(pal) {
  const c = createCanvas(28, 28);
  const main = [
    [5, 4],
    [9, 8],
    [11, 13],
    [16, 17],
    [19, 22],
    [22, 24]
  ];
  const branch1 = [
    [11, 13],
    [7, 16],
    [5, 20]
  ];
  const branch2 = [
    [16, 17],
    [21, 16],
    [24, 18]
  ];
  drawPolyline(c, offsetPts(main, 1, 0), pal.rim, 1);
  drawPolyline(c, offsetPts(branch1, 1, 1), pal.rim, 1);
  drawPolyline(c, offsetPts(branch2, 0, -1), pal.rim, 1);
  drawPolyline(c, main, pal.mid, 2);
  drawPolyline(c, main, pal.deep, 1);
  drawPolyline(c, branch1, pal.deep, 1);
  drawPolyline(c, branch2, pal.deep, 1);
  return c;
}

function makeCrackRight(pal) {
  const c = createCanvas(28, 28);
  const main = [
    [23, 4],
    [19, 9],
    [16, 13],
    [12, 17],
    [9, 22],
    [6, 24]
  ];
  const branch1 = [
    [16, 13],
    [21, 16],
    [23, 20]
  ];
  const branch2 = [
    [12, 17],
    [7, 16],
    [4, 18]
  ];
  drawPolyline(c, offsetPts(main, -1, 0), pal.rim, 1);
  drawPolyline(c, offsetPts(branch1, -1, 1), pal.rim, 1);
  drawPolyline(c, offsetPts(branch2, 0, -1), pal.rim, 1);
  drawPolyline(c, main, pal.mid, 2);
  drawPolyline(c, main, pal.deep, 1);
  drawPolyline(c, branch1, pal.deep, 1);
  drawPolyline(c, branch2, pal.deep, 1);
  return c;
}

function makeCrackLarge(pal) {
  const c = createCanvas(36, 36);
  const spine = [
    [17, 3],
    [15, 9],
    [19, 15],
    [16, 21],
    [20, 27],
    [18, 33]
  ];
  const left1 = [
    [15, 9],
    [9, 12],
    [5, 16]
  ];
  const left2 = [
    [16, 21],
    [10, 24],
    [6, 29]
  ];
  const right1 = [
    [19, 15],
    [25, 13],
    [30, 17]
  ];
  const right2 = [
    [20, 27],
    [26, 28],
    [31, 31]
  ];
  for (const seg of [spine, left1, left2, right1, right2]) {
    drawPolyline(c, offsetPts(seg, 1, 1), pal.rim, 1);
  }
  drawPolyline(c, spine, pal.mid, 3);
  drawPolyline(c, spine, pal.deep, 1);
  for (const seg of [left1, left2, right1, right2]) {
    drawPolyline(c, seg, pal.mid, 2);
    drawPolyline(c, seg, pal.deep, 1);
  }
  return c;
}

function makeBreachHole(pal) {
  const c = createCanvas(32, 28);
  const outer = [
    [9, 5],
    [18, 4],
    [25, 9],
    [27, 16],
    [22, 22],
    [12, 23],
    [6, 18],
    [5, 11]
  ];
  const inner = [
    [11, 8],
    [18, 7],
    [22, 11],
    [23, 16],
    [19, 20],
    [12, 20],
    [9, 16],
    [8, 12]
  ];
  c.fillPolygon(offsetPts(outer, 1, 1), pal.rim);
  c.fillPolygon(outer, pal.mid);
  c.fillPolygon(inner, pal.deep);
  // Radiating cracks
  drawPolyline(c, [[9, 5], [5, 2]], pal.deep, 1);
  drawPolyline(c, [[25, 9], [29, 6]], pal.deep, 1);
  drawPolyline(c, [[22, 22], [27, 25]], pal.deep, 1);
  drawPolyline(c, [[6, 18], [2, 21]], pal.deep, 1);
  // Chipped edge highlights
  drawPolyline(c, [[12, 23], [22, 22], [27, 16]], pal.rimLight, 1);
  return c;
}

function makeRubbleBase(pal) {
  const c = createCanvas(36, 20);
  // Ground shadow
  c.fillEllipse(18, 14, 15, 4.5, pal.shadow);
  // Rocks
  const rocks = [
    { cx: 10, cy: 13, rx: 4, ry: 2.5, col: pal.stoneB },
    { cx: 17, cy: 11, rx: 5, ry: 3.5, col: pal.stoneA },
    { cx: 24, cy: 13, rx: 4.5, ry: 2.8, col: pal.stoneB },
    { cx: 13, cy: 15, rx: 3.2, ry: 2, col: pal.stoneDark },
    { cx: 21, cy: 15, rx: 3.5, ry: 2.2, col: pal.stoneA },
    { cx: 29, cy: 14, rx: 2.5, ry: 1.6, col: pal.stoneDark },
    { cx: 6, cy: 14, rx: 2.3, ry: 1.5, col: pal.stoneA }
  ];
  for (const r of rocks) {
    c.fillEllipse(r.cx, r.cy, r.rx, r.ry, r.col);
    c.fillEllipse(r.cx - 0.8, r.cy - 0.8, Math.max(1, r.rx * 0.55), Math.max(1, r.ry * 0.45), pal.rimLight);
  }
  return c;
}

function makeScorch(pal) {
  const c = createCanvas(32, 24);
  c.fillEllipse(16, 13, 13, 8, [34, 24, 18, 85]);
  c.fillEllipse(15, 12, 9, 5.5, [28, 18, 12, 135]);
  c.fillEllipse(17, 11, 5, 3.5, [20, 12, 8, 180]);
  // Subtle wispy soot streaks upward
  c.drawLine(14, 10, 13, 4, [28, 18, 12, 110], 2);
  c.drawLine(18, 10, 19, 5, [28, 18, 12, 100], 2);
  c.drawLine(16, 11, 16, 3, [20, 12, 8, 120], 1);
  return c;
}

function makeGlowingFissure(pal, core, mid, glow) {
  const c = createCanvas(32, 28);
  const spine = [
    [6, 18],
    [12, 15],
    [16, 12],
    [21, 14],
    [26, 9]
  ];
  const branch = [
    [16, 12],
    [14, 6],
    [18, 3]
  ];
  const branch2 = [
    [12, 15],
    [14, 21],
    [18, 24]
  ];
  for (const seg of [spine, branch, branch2]) {
    drawPolyline(c, seg, glow, 5);
    drawPolyline(c, seg, pal.deep, 3);
    drawPolyline(c, seg, mid, 2);
    drawPolyline(c, seg, core, 1);
  }
  return c;
}

// ============================================================================
// Timber generators
// ============================================================================
function makeTimberSplinter() {
  const c = createCanvas(28, 28);
  const main = [
    [5, 19],
    [11, 15],
    [16, 13],
    [23, 8]
  ];
  const split1 = [
    [11, 15],
    [8, 9],
    [10, 5]
  ];
  const split2 = [
    [16, 13],
    [20, 18],
    [23, 21]
  ];
  drawPolyline(c, offsetPts(main, 0, 1), TIMBER.rim, 1);
  drawPolyline(c, offsetPts(split1, 1, 0), TIMBER.rimLight, 1);
  drawPolyline(c, main, TIMBER.mid, 3);
  drawPolyline(c, main, TIMBER.deep, 1);
  drawPolyline(c, split1, TIMBER.deep, 1);
  drawPolyline(c, split2, TIMBER.deep, 1);
  return c;
}

function makeTimberHole() {
  const c = createCanvas(32, 28);
  const outer = [
    [7, 8],
    [23, 6],
    [26, 17],
    [18, 22],
    [8, 20],
    [5, 13]
  ];
  const inner = [
    [10, 10],
    [20, 9],
    [22, 16],
    [16, 19],
    [10, 17],
    [9, 13]
  ];
  c.fillPolygon(offsetPts(outer, 1, 1), TIMBER.rim);
  c.fillPolygon(outer, TIMBER.mid);
  c.fillPolygon(inner, TIMBER.deep);
  // Jagged wood splinters poking into hole
  c.drawLine(7, 11, 13, 12, TIMBER.rimLight, 1);
  c.drawLine(25, 12, 19, 13, TIMBER.rimLight, 1);
  c.drawLine(14, 21, 15, 16, TIMBER.rim, 1);
  c.drawLine(18, 7, 17, 11, TIMBER.rim, 1);
  return c;
}

function makeTimberScorch() {
  const c = createCanvas(32, 24);
  c.fillEllipse(16, 13, 13, 8, TIMBER.charSoft);
  c.fillEllipse(15, 12, 9, 5.5, TIMBER.char);
  c.fillEllipse(16, 12, 5, 3, TIMBER.deep);
  c.drawLine(12, 9, 11, 3, TIMBER.charSoft, 2);
  c.drawLine(16, 8, 16, 2, TIMBER.char, 2);
  c.drawLine(20, 10, 21, 4, TIMBER.charSoft, 2);
  return c;
}

function makeTimberDebris() {
  const c = createCanvas(36, 20);
  c.fillEllipse(18, 14, 15, 4.5, TIMBER.shadow);
  // Broken planks
  c.drawLine(6, 15, 16, 11, TIMBER.woodB, 3);
  c.drawLine(6, 14, 16, 10, TIMBER.rim, 1);
  c.drawLine(14, 16, 27, 12, TIMBER.woodA, 3);
  c.drawLine(14, 15, 27, 11, TIMBER.rimLight, 1);
  c.drawLine(19, 11, 29, 16, TIMBER.woodB, 2);
  c.drawLine(9, 12, 18, 15, TIMBER.char, 2);
  return c;
}

// ============================================================================
// Animated FX generators (6 frames each, seamless loops)
// ============================================================================
function makeFireFrames(width, height, scale) {
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const c = createCanvas(width, height);
    const phase = (f / 6) * Math.PI * 2;
    const cx = width / 2;
    const baseY = height - 4;
    const sway1 = Math.sin(phase) * 2.2 * scale;
    const sway2 = Math.cos(phase + 1.1) * 1.8 * scale;
    const hBoost = Math.sin(phase * 2) * 2.0 * scale;

    // Outer deep red-orange glow
    c.fillEllipse(cx, baseY - 5 * scale, 7.5 * scale, 6.5 * scale, [196, 42, 14, 160]);
    // Main flame body (orange)
    c.fillPolygon(
      [
        [cx - 6.5 * scale, baseY - 2],
        [cx - 5 * scale + sway2 * 0.4, baseY - 10 * scale],
        [cx + sway1, baseY - (20 * scale + hBoost)],
        [cx + 5 * scale + sway2 * 0.4, baseY - 10 * scale],
        [cx + 6.5 * scale, baseY - 2],
        [cx, baseY + 1]
      ],
      [238, 92, 18, 240]
    );
    // Side lick
    c.fillPolygon(
      [
        [cx - 4 * scale, baseY - 4 * scale],
        [cx - 6.5 * scale + sway2, baseY - 13 * scale],
        [cx - 1.5 * scale, baseY - 9 * scale]
      ],
      [246, 134, 24, 230]
    );
    c.fillPolygon(
      [
        [cx + 4 * scale, baseY - 4 * scale],
        [cx + 6.5 * scale - sway2, baseY - 12 * scale],
        [cx + 1.5 * scale, baseY - 8 * scale]
      ],
      [246, 134, 24, 230]
    );
    // Inner bright yellow core
    c.fillPolygon(
      [
        [cx - 3.8 * scale, baseY - 2],
        [cx - 2.5 * scale + sway1 * 0.5, baseY - 8 * scale],
        [cx + sway1 * 0.7, baseY - (14 * scale + hBoost * 0.6)],
        [cx + 2.5 * scale + sway1 * 0.5, baseY - 8 * scale],
        [cx + 3.8 * scale, baseY - 2]
      ],
      [255, 206, 56, 250]
    );
    // White-hot base core
    c.fillEllipse(cx, baseY - 3.5 * scale, 2.5 * scale, 2.8 * scale, [255, 246, 186, 255]);
    // Floating ember spark
    const emberT = ((f + 2) % 6) / 6;
    const ex = cx + Math.sin(phase + 2) * 4 * scale;
    const ey = baseY - (12 + emberT * 14) * scale;
    c.setPixel(ex, ey, [255, 224, 102, 230]);
    c.setPixel(ex + 1, ey, [240, 110, 24, 180]);

    frames.push(c);
  }
  return frames;
}

function makeSmokeFrames(width, height, dark) {
  const frames = [];
  const baseColor = dark ? [36, 34, 38] : [132, 136, 144];
  const hiColor = dark ? [68, 66, 74] : [184, 190, 198];
  for (let f = 0; f < 6; f++) {
    const c = createCanvas(width, height);
    const cx = width / 2;
    // 3 staggered rising puffs for a seamless loop
    for (let p = 0; p < 3; p++) {
      const t = ((f + p * 2) % 6) / 6; // 0 -> 1
      const y = height - 6 - t * (height - 14);
      const x = cx + Math.sin(t * Math.PI * 2 + p) * (width * 0.14);
      const r = (3.5 + t * (width * 0.17));
      const alpha = Math.round(Math.sin(t * Math.PI) * (dark ? 185 : 140));
      if (alpha <= 5) continue;
      c.fillEllipse(x, y, r, r * 0.78, [...baseColor, alpha]);
      c.fillEllipse(x - r * 0.25, y - r * 0.22, r * 0.55, r * 0.42, [...hiColor, Math.round(alpha * 0.75)]);
    }
    frames.push(c);
  }
  return frames;
}

function makeSparkFrames(width, height, coreRgb, glowRgb) {
  const frames = [];
  for (let f = 0; f < 6; f++) {
    const c = createCanvas(width, height);
    const cx = width / 2;
    for (let p = 0; p < 5; p++) {
      const t = ((f + p * 1.2) % 6) / 6;
      const x = cx + Math.sin(p * 2.3 + t * Math.PI * 2) * (width * 0.32);
      const y = height - 5 - t * (height - 10);
      const a = Math.round(Math.sin(t * Math.PI) * 245);
      if (a < 20) continue;
      c.fillEllipse(x, y, 2, 2, [...glowRgb, Math.round(a * 0.55)]);
      c.setPixel(x, y, [...coreRgb, a]);
      c.setPixel(x + 1, y, [...coreRgb, Math.round(a * 0.8)]);
    }
    frames.push(c);
  }
  return frames;
}

async function main() {
  const writes = [];

  // Sandstone kit (Tivara)
  writes.push(["sandstone/crack-left.png", makeCrackLeft(SANDSTONE)]);
  writes.push(["sandstone/crack-right.png", makeCrackRight(SANDSTONE)]);
  writes.push(["sandstone/crack-large.png", makeCrackLarge(SANDSTONE)]);
  writes.push(["sandstone/breach-hole.png", makeBreachHole(SANDSTONE)]);
  writes.push(["sandstone/rubble-base.png", makeRubbleBase(SANDSTONE)]);
  writes.push(["sandstone/scorch.png", makeScorch(SANDSTONE)]);

  // Froststone kit (Skaduwee)
  writes.push(["froststone/crack-left.png", makeCrackLeft(FROSTSTONE)]);
  writes.push(["froststone/crack-right.png", makeCrackRight(FROSTSTONE)]);
  writes.push(["froststone/crack-large.png", makeCrackLarge(FROSTSTONE)]);
  writes.push(["froststone/breach-hole.png", makeBreachHole(FROSTSTONE)]);
  writes.push(["froststone/rubble-base.png", makeRubbleBase(FROSTSTONE)]);
  writes.push([
    "froststone/ember-fissure.png",
    makeGlowingFissure(FROSTSTONE, FROSTSTONE.emberCore, FROSTSTONE.emberMid, FROSTSTONE.emberGlow)
  ]);
  writes.push([
    "froststone/frost-fissure.png",
    makeGlowingFissure(FROSTSTONE, FROSTSTONE.frostCore, FROSTSTONE.frostMid, FROSTSTONE.frostGlow)
  ]);

  // Timber kit (Shared / Wood / Roofs)
  writes.push(["timber/crack-splinter.png", makeTimberSplinter()]);
  writes.push(["timber/hole-broken.png", makeTimberHole()]);
  writes.push(["timber/scorch-char.png", makeTimberScorch()]);
  writes.push(["timber/debris-base.png", makeTimberDebris()]);

  // Looping FX
  makeFireFrames(24, 32, 0.95).forEach((c, i) => writes.push([`fx/fire-small/fire-small-${i + 1}.png`, c]));
  makeFireFrames(36, 44, 1.35).forEach((c, i) => writes.push([`fx/fire-large/fire-large-${i + 1}.png`, c]));
  makeSmokeFrames(28, 40, false).forEach((c, i) => writes.push([`fx/smoke-light/smoke-light-${i + 1}.png`, c]));
  makeSmokeFrames(36, 48, true).forEach((c, i) => writes.push([`fx/smoke-heavy/smoke-heavy-${i + 1}.png`, c]));
  makeSparkFrames(28, 36, [255, 226, 128], [244, 102, 24]).forEach((c, i) =>
    writes.push([`fx/sparks-ember/sparks-ember-${i + 1}.png`, c])
  );
  makeSparkFrames(28, 36, [216, 250, 255], [76, 196, 246]).forEach((c, i) =>
    writes.push([`fx/sparks-frost/sparks-frost-${i + 1}.png`, c])
  );

  for (const [relPath, canvas] of writes) {
    await saveCanvas(relPath, canvas);
  }

  console.log(`Generated ${writes.length} building damage placeholder sprites in ${path.relative(REPO_ROOT, OUT_ROOT)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
