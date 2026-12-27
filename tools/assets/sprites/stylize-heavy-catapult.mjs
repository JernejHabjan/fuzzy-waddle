#!/usr/bin/env node
/**
 * Heavy Catapult pixel-art stylizer CLI + interactive HTML tuner generator (Issue #1016).
 *
 * Zero external runtime dependencies (pure Node.js PNG codec using node:zlib) so it works
 * in fresh worktrees even before `pnpm install`.
 *
 * Usage:
 *   # Generate interactive HTML tuner at tmp/heavy-catapult-tuner/index.html
 *   node tools/assets/sprites/stylize-heavy-catapult.mjs --tuner
 *
 *   # Apply default preset (or custom JSON preset) to all 306 Heavy Catapult PNGs
 *   # Reads unmodified originals from --git-ref HEAD so repeated runs never degrade quality!
 *   node tools/assets/sprites/stylize-heavy-catapult.mjs --apply --git-ref HEAD
 *   node tools/assets/sprites/stylize-heavy-catapult.mjs --apply --git-ref HEAD --preset '{"shades":8,"ironMix":0.5}'
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";
import { DEFAULT_PRESET, PRESETS, stylizeRgba } from "./heavy-catapult-stylizer-core.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../../..");
const CATAPULT_DIR = join(
  ROOT,
  "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/siege_weapons/catapult"
);
const LPC_DIR = join(
  ROOT,
  "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/siege_weapons/lpc-siege-weapons/catapult"
);
const TILES_DIR = join(ROOT, "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/tiles");
const TUNER_OUT = join(ROOT, "tmp/heavy-catapult-tuner/index.html");

// ---------------- Minimal zero-dependency PNG RGBA codec ----------------
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error("Not a valid PNG");
  let offset = 8;
  let width = 0,
    height = 0,
    colorType = 0;
  let palette = null;
  let trns = null;
  const idatParts = [];

  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buf.subarray(offset + 8, offset + 8 + len);
    offset += 12 + len;
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8) throw new Error(`Unsupported PNG bit depth: ${bitDepth}`);
      if (data[12] !== 0) throw new Error("Interlaced PNGs are not supported");
    } else if (type === "PLTE") {
      palette = data;
    } else if (type === "tRNS") {
      trns = data;
    } else if (type === "IDAT") {
      idatParts.push(data);
    } else if (type === "IEND") {
      break;
    }
  }

  const raw = inflateSync(Buffer.concat(idatParts));
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : 1;
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const dstStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + x];
      const a = x >= bpp ? recon[dstStart + x - bpp] : 0;
      const b = y > 0 ? recon[dstStart - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[dstStart - stride + x - bpp] : 0;
      let out;
      if (filter === 0) out = val;
      else if (filter === 1) out = (val + a) & 255;
      else if (filter === 2) out = (val + b) & 255;
      else if (filter === 3) out = (val + ((a + b) >> 1)) & 255;
      else if (filter === 4) out = (val + paeth(a, b, c)) & 255;
      else throw new Error(`Unknown PNG filter ${filter}`);
      recon[dstStart + x] = out;
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  if (colorType === 6) {
    rgba.set(recon);
  } else if (colorType === 2) {
    for (let i = 0, s = 0, d = 0; i < width * height; i++, s += 3, d += 4) {
      rgba[d] = recon[s];
      rgba[d + 1] = recon[s + 1];
      rgba[d + 2] = recon[s + 2];
      rgba[d + 3] = 255;
    }
  } else if (colorType === 3 && palette) {
    for (let i = 0, d = 0; i < width * height; i++, d += 4) {
      const idx = recon[i];
      rgba[d] = palette[idx * 3];
      rgba[d + 1] = palette[idx * 3 + 1];
      rgba[d + 2] = palette[idx * 3 + 2];
      rgba[d + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  } else if (colorType === 4) {
    for (let i = 0, s = 0, d = 0; i < width * height; i++, s += 2, d += 4) {
      rgba[d] = rgba[d + 1] = rgba[d + 2] = recon[s];
      rgba[d + 3] = recon[s + 1];
    }
  } else if (colorType === 0) {
    for (let i = 0, d = 0; i < width * height; i++, d += 4) {
      rgba[d] = rgba[d + 1] = rgba[d + 2] = recon[i];
      rgba[d + 3] = 255;
    }
  } else {
    throw new Error(`Unsupported PNG colorType: ${colorType}`);
  }
  return { width, height, rgba };
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0))
  ]);
}

// ---------------- File discovery & git-ref reading ----------------
function listPngs(dir) {
  const out = [];
  function walk(d) {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === "_preparing") continue;
        walk(p);
      } else if (ent.name.toLowerCase().endsWith(".png")) {
        // Keep root stone sprites (projectile.png, rocks.png) separate from wooden catapult frames
        if (d === dir) continue;
        out.push(p);
      }
    }
  }
  walk(dir);
  return out.sort();
}

/** Index all PNGs inside an external source directory by lowercase filename. */
function indexSourceDir(sourceDir) {
  const index = new Map();
  function walk(d) {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.name.toLowerCase().endsWith(".png")) {
        index.set(ent.name.toLowerCase(), p);
      }
    }
  }
  walk(sourceDir);
  return index;
}

/** Batch-read multiple files from --source-dir, a git ref, or the working tree. */
function readAllSourceBytes(absPaths, { gitRef = null, sourceDir = null } = {}) {
  const map = new Map();
  if (sourceDir) {
    const index = indexSourceDir(sourceDir);
    for (const p of absPaths) {
      const hit = index.get(basename(p).toLowerCase());
      if (!hit) throw new Error(`Missing ${basename(p)} in --source-dir ${sourceDir}`);
      map.set(p, readFileSync(hit));
    }
    return map;
  }
  if (!gitRef) {
    for (const p of absPaths) map.set(p, readFileSync(p));
    return map;
  }
  const input = absPaths.map((p) => `${gitRef}:${relative(ROOT, p).replace(/\\/g, "/")}`).join("\n") + "\n";
  const out = execFileSync("git", ["cat-file", "--batch"], {
    cwd: ROOT,
    input,
    maxBuffer: 100 * 1024 * 1024
  });
  let offset = 0;
  for (const p of absPaths) {
    const nl = out.indexOf(10, offset);
    const header = out.subarray(offset, nl).toString("utf8").trim();
    offset = nl + 1;
    const parts = header.split(" ");
    if (parts[1] === "missing") throw new Error(`Missing in git ref ${gitRef}: ${p}`);
    const size = Number(parts[2]);
    map.set(p, out.subarray(offset, offset + size));
    offset += size + 1; // skip trailing LF
  }
  return map;
}

function targetSizeFor(width, height) {
  // Pristine itch.io renders are 2x (309x282); repo HeavyCatapult frames are 155x141
  return width > 200
    ? { targetW: Math.round(width * 0.5), targetH: Math.round(height * 0.5) }
    : { targetW: width, targetH: height };
}

function toDataUri(buf) {
  return `data:image/png;base64,${buf.toString("base64")}`;
}

// ---------------- Interactive HTML Tuner Generator ----------------
function generateTunerHtml({ gitRef = "HEAD", sourceDir = null } = {}) {
  const sampleDefs = [
    { label: "Move S (Idle)", rel: "move/s/catapult_move_00000.png" },
    { label: "Throw SE", rel: "throw/se/catapult_throw_10008.png" },
    { label: "Load W", rel: "load/w/catapult_load_60017.png" },
    { label: "Move NE", rel: "move/ne/catapult_move_30014.png" },
    { label: "Break SE", rel: "break/se/catapult_break_10014.png" },
    { label: "Move E", rel: "move/e/catapult_move_20008.png" }
  ];
  const sampleBytes = readAllSourceBytes(
    sampleDefs.map((s) => join(CATAPULT_DIR, s.rel)),
    { gitRef, sourceDir }
  );
  const currentBytes = sourceDir
    ? readAllSourceBytes(
        sampleDefs.map((s) => join(CATAPULT_DIR, s.rel)),
        { gitRef: gitRef || "HEAD" }
      )
    : null;
  const samples = sampleDefs.map((s) => ({
    label: s.label,
    rel: s.rel,
    dataUri: toDataUri(sampleBytes.get(join(CATAPULT_DIR, s.rel))),
    currentDataUri: currentBytes ? toDataUri(currentBytes.get(join(CATAPULT_DIR, s.rel))) : null
  }));

  const refs = [
    { label: "LPC Catapult Lvl 1 (S)", path: join(LPC_DIR, "level1/move/s/0.png"), scale: 0.75 },
    { label: "LPC Catapult Lvl 2 (SE)", path: join(LPC_DIR, "level2/move/se/0.png"), scale: 0.75 }
  ].map((r) => ({
    label: r.label,
    scale: r.scale,
    dataUri: toDataUri(readFileSync(r.path))
  }));

  const tiles = [
    { id: "grass", label: "Game Grass", path: join(TILES_DIR, "0009_grass-light.png") },
    { id: "sand", label: "Game Sand", path: join(TILES_DIR, "0001_sand.png") }
  ]
    .filter((t) => existsSync(t.path))
    .map((t) => ({ id: t.id, label: t.label, dataUri: toDataUri(readFileSync(t.path)) }));

  const coreSource = readFileSync(join(__dirname, "heavy-catapult-stylizer-core.mjs"), "utf8").replace(
    /\bexport\s+/g,
    ""
  );

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Heavy Catapult Pixel-Art Tuner (Issue #1016)</title>
<style>
  :root { --bg:#12141a; --panel:#1a1e28; --border:#2b3242; --text:#e6eaf2; --muted:#9aa4b8; --accent:#e09a4b; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--text); display:grid; grid-template-columns: 340px 1fr; min-height:100vh; }
  aside { background:var(--panel); border-right:1px solid var(--border); padding:16px; overflow-y:auto; max-height:100vh; position:sticky; top:0; }
  main { padding:20px; overflow-y:auto; }
  h1 { font-size:16px; margin:0 0 6px; }
  h2 { font-size:12px; text-transform:uppercase; letter-spacing:0.08em; color:var(--muted); margin:16px 0 8px; }
  p.sub { font-size:12px; color:var(--muted); margin:0 0 12px; line-height:1.4; }
  .preset-bar { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
  button { background:#252c3b; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:6px 10px; font-size:12px; cursor:pointer; }
  button:hover { border-color:var(--accent); }
  button.primary { background:var(--accent); color:#1a1208; font-weight:600; border-color:var(--accent); }
  .control { margin-bottom:10px; }
  .control label { display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px; }
  .control label span.val { color:var(--accent); font-family: ui-monospace, Consolas, monospace; }
  input[type="range"] { width:100%; accent-color: var(--accent); }
  .row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
  select, input[type="color"] { background:#252c3b; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-size:12px; }
  .ramp-preview { display:flex; gap:4px; margin:6px 0 10px; }
  .swatch { flex:1; height:18px; border-radius:3px; border:1px solid rgba(255,255,255,0.18); }
  .toolbar { display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:16px; padding-bottom:12px; border-bottom:1px solid var(--border); }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(520px, 1fr)); gap:16px; }
  .card { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; }
  .card-title { font-size:13px; font-weight:600; margin-bottom:8px; display:flex; justify-content:space-between; color:var(--text); }
  .card-title small { color:var(--muted); font-weight:400; font-family:ui-monospace, Consolas, monospace; }
  .pair { display:flex; gap:10px; justify-content:center; align-items:center; flex-wrap:wrap; }
  .stage { display:flex; flex-direction:column; align-items:center; gap:4px; }
  .stage span { font-size:11px; color:var(--muted); }
  .canvas-box { border:1px solid var(--border); border-radius:6px; padding:8px; display:flex; align-items:center; justify-content:center; overflow:hidden; }
  canvas, img.pixel { image-rendering: pixelated; display:block; }
  .bg-grass { background-repeat: repeat; image-rendering: pixelated; }
  .bg-sand { background-repeat: repeat; image-rendering: pixelated; }
  .bg-dark { background: #1c222e; }
  .bg-light { background: #d9dde5; }
  .bg-check { background: conic-gradient(#2c3240 90deg, #212633 90deg 180deg, #2c3240 180deg 270deg, #212633 270deg) 0 0/16px 16px; }
  .ref-strip { display:flex; gap:16px; flex-wrap:wrap; margin-bottom:18px; align-items:center; background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; }
  .export-box { margin-top:14px; }
  textarea { width:100%; height:76px; background:#0e1016; color:#cfd8ea; border:1px solid var(--border); border-radius:6px; padding:8px; font-family:ui-monospace, Consolas, monospace; font-size:11px; resize:vertical; }
  .toast { font-size:11px; color:#7ee787; min-height:16px; margin-top:4px; }
</style>
</head>
<body>
<aside>
  <h1>Heavy Catapult Stylizer</h1>
  <p class="sub">Tune sliders live. Uses the exact same JS algorithm as the Node batch CLI for all 306 PNGs.</p>

  <h2>Presets</h2>
  <div class="preset-bar" id="presetBar"></div>

  <h2>Pixel Grid, Sharpness &amp; Detail</h2>
  <div class="control"><label>Pixel Scale (1.0 = finest) <span class="val" id="v_pixelScale"></span></label><input id="pixelScale" type="range" min="0.45" max="1.00" step="0.02" /></div>
  <div class="control row">
    <label>Downscale Filter
      <select id="downscaleMode">
        <option value="crisp">Crisp (Area + Sharpen)</option>
        <option value="nearest">Nearest (Raw Hard Pixels)</option>
        <option value="area">Smooth Area</option>
      </select>
    </label>
  </div>
  <div class="control"><label>Sharpen (Unsharp Mask) <span class="val" id="v_sharpenStrength"></span></label><input id="sharpenStrength" type="range" min="0" max="2.2" step="0.05" /></div>
  <div class="control"><label>Micro-Contrast (Fine Detail) <span class="val" id="v_microContrast"></span></label><input id="microContrast" type="range" min="0" max="1.0" step="0.05" /></div>
  <div class="control"><label>Edge-Preserving Denoise <span class="val" id="v_denoiseStrength"></span></label><input id="denoiseStrength" type="range" min="0" max="3" step="1" /></div>
  <div class="control"><label>Alpha Threshold <span class="val" id="v_alphaThreshold"></span></label><input id="alphaThreshold" type="range" min="60" max="220" step="5" /></div>
  <div class="control row">
    <label style="gap:6px;align-items:center;"><input id="pruneOrphans" type="checkbox" /> Prune 1px orphans</label>
    <label style="gap:6px;align-items:center;"><input id="despeckle" type="checkbox" /> Despeckle</label>
  </div>

  <h2>Tone &amp; Shading</h2>
  <div class="control"><label>Shades per Ramp <span class="val" id="v_shades"></span></label><input id="shades" type="range" min="4" max="10" step="1" /></div>
  <div class="control"><label>Original Color Blend <span class="val" id="v_preserveOriginalColor"></span></label><input id="preserveOriginalColor" type="range" min="0" max="1" step="0.05" /></div>
  <div class="control"><label>Saturation <span class="val" id="v_saturation"></span></label><input id="saturation" type="range" min="0.5" max="1.8" step="0.05" /></div>
  <div class="control"><label>Gamma (Midtones) <span class="val" id="v_gamma"></span></label><input id="gamma" type="range" min="0.6" max="1.5" step="0.02" /></div>
  <div class="control"><label>Contrast <span class="val" id="v_contrast"></span></label><input id="contrast" type="range" min="0.7" max="1.6" step="0.02" /></div>
  <div class="control"><label>Brightness <span class="val" id="v_brightness"></span></label><input id="brightness" type="range" min="-0.25" max="0.25" step="0.01" /></div>
  <div class="control"><label>Bayer 2×2 Dither <span class="val" id="v_ditherStrength"></span></label><input id="ditherStrength" type="range" min="0" max="1" step="0.05" /></div>

  <h2>Timber Palette (3-Stop)</h2>
  <div class="control row">
    <label>Shadow <input id="shadowColor" type="color" /></label>
    <label>Mid <input id="midColor" type="color" /></label>
    <label>Highlight <input id="highlightColor" type="color" /></label>
  </div>
  <div class="control"><label>Cool Shadow Shift <span class="val" id="v_shadowCoolness"></span></label><input id="shadowCoolness" type="range" min="0" max="1" step="0.05" /></div>
  <div class="ramp-preview" id="woodRampBar" title="Timber Ramp"></div>

  <h2>Iron &amp; Rope Material Splits</h2>
  <div class="control"><label>Iron / Metal Split <span class="val" id="v_ironMix"></span></label><input id="ironMix" type="range" min="0" max="1" step="0.05" /></div>
  <div class="control"><label>Iron Max Luminance <span class="val" id="v_ironMaxLum"></span></label><input id="ironMaxLum" type="range" min="0.2" max="1.0" step="0.02" /></div>
  <div class="control row"><label>Iron Color <input id="ironColor" type="color" /></label></div>
  <div class="ramp-preview" id="ironRampBar" title="Iron Ramp"></div>

  <div class="control"><label>Rope / Pale Highlight Split <span class="val" id="v_ropeMix"></span></label><input id="ropeMix" type="range" min="0" max="1" step="0.05" /></div>
  <div class="control"><label>Rope Min Luminance <span class="val" id="v_ropeMinLum"></span></label><input id="ropeMinLum" type="range" min="0.45" max="0.92" step="0.02" /></div>
  <div class="control row"><label>Rope Color <input id="ropeColor" type="color" /></label></div>
  <div class="ramp-preview" id="ropeRampBar" title="Rope Ramp"></div>

  <h2>Linework &amp; Outline</h2>
  <div class="control"><label>Interior Crease Darkening <span class="val" id="v_creaseStrength"></span></label><input id="creaseStrength" type="range" min="0" max="1" step="0.05" /></div>
  <div class="control row">
    <label>Thickness <select id="outlineThickness"><option value="0">Off</option><option value="1">1px</option><option value="2">2px</option></select></label>
    <label>Mode <select id="outlineMode"><option value="outer">Outer</option><option value="inner">Inner</option></select></label>
    <label>Color <input id="outlineColor" type="color" /></label>
  </div>
  <div class="control row">
    <label style="gap:6px;align-items:center;"><input id="tintedOutline" type="checkbox" /> Auto-tint outline from adjacent pixel</label>
  </div>

  <div class="export-box">
    <h2>Apply to All 306 PNGs</h2>
    <textarea id="cliOut" readonly></textarea>
    <div class="row" style="margin-top:6px;">
      <button class="primary" id="copyCli">Copy CLI Command</button>
      <button id="copyJson">Copy Preset JSON</button>
    </div>
    <div class="toast" id="toast"></div>
  </div>
</aside>

<main>
  <div class="toolbar">
    <label>Zoom:
      <select id="zoomSel">
        <option value="1">1× (In-game)</option>
        <option value="2" selected>2×</option>
        <option value="3">3×</option>
      </select>
    </label>
    <label>Background:
      <select id="bgSel">
        <option value="grass" selected>Game Grass</option>
        <option value="sand">Game Sand</option>
        <option value="check">Checkerboard</option>
        <option value="dark">Dark</option>
        <option value="light">Light</option>
      </select>
    </label>
    <span style="font-size:12px;color:var(--muted);">In-game scales: Heavy Catapult <code>0.8×</code> vs Regular LPC Catapult <code>0.75×</code></span>
  </div>

  <div class="ref-strip" id="refStrip"></div>
  <div class="grid" id="sampleGrid"></div>
</main>

<script>
${coreSource}

const SAMPLES = ${JSON.stringify(samples)};
const REFS = ${JSON.stringify(refs)};
const TILES = ${JSON.stringify(tiles)};
const SOURCE_DIR = ${JSON.stringify(sourceDir)};

let state = { ...DEFAULT_PRESET };
let zoom = 2;
let bgMode = "grass";
const loadedSamples = [];

const numKeys = [
  "pixelScale","sharpenStrength","microContrast","denoiseStrength","alphaThreshold","shades","preserveOriginalColor",
  "saturation","gamma","contrast","brightness","ditherStrength",
  "shadowCoolness","ironMix","ironMaxLum","ropeMix","ropeMinLum","creaseStrength"
];
const boolKeys = ["pruneOrphans","despeckle","tintedOutline"];
const colorKeys = ["shadowColor","midColor","highlightColor","ironColor","ropeColor","outlineColor"];

function applyBg(el) {
  el.className = "canvas-box bg-" + bgMode;
  el.style.backgroundImage = "";
  const tile = TILES.find(t => t.id === bgMode);
  if (tile) el.style.backgroundImage = 'url("' + tile.dataUri + '")';
}

function syncInputsFromState() {
  for (const k of numKeys) {
    document.getElementById(k).value = state[k];
    document.getElementById("v_" + k).textContent = state[k];
  }
  for (const k of boolKeys) document.getElementById(k).checked = !!state[k];
  for (const k of colorKeys) document.getElementById(k).value = state[k];
  document.getElementById("downscaleMode").value = state.downscaleMode || "crisp";
  document.getElementById("outlineThickness").value = String(state.outlineThickness);
  document.getElementById("outlineMode").value = state.outlineMode;
}

function updateRampBars() {
  const { woodRamp, ironRamp, ropeRamp } = buildRamps(state);
  const renderBar = (id, ramp) => {
    const el = document.getElementById(id);
    el.innerHTML = ramp.map(rgb => {
      const hex = "#" + rgb.map(v => v.toString(16).padStart(2, "0")).join("");
      return '<div class="swatch" style="background:' + hex + '" title="' + hex + '"></div>';
    }).join("");
  };
  renderBar("woodRampBar", woodRamp);
  renderBar("ironRampBar", ironRamp);
  renderBar("ropeRampBar", ropeRamp);
}

function updateCliBox() {
  const json = JSON.stringify(state);
  const srcFlag = SOURCE_DIR ? ' --source-dir "' + SOURCE_DIR + '"' : " --git-ref HEAD";
  document.getElementById("cliOut").value =
    "node tools/assets/sprites/stylize-heavy-catapult.mjs --apply" + srcFlag + " --preset '" + json + "'";
}

function renderAll() {
  updateRampBars();
  updateCliBox();

  // References
  const refStrip = document.getElementById("refStrip");
  refStrip.innerHTML = '<div style="font-size:12px;font-weight:600;color:var(--muted);">In-game Reference<br/>(scaled to match)</div>';
  for (const r of REFS) {
    const wrap = document.createElement("div");
    wrap.className = "stage";
    const box = document.createElement("div");
    applyBg(box);
    const img = document.createElement("img");
    img.src = r.dataUri;
    img.className = "pixel";
    img.style.width = Math.round(128 * r.scale * zoom) + "px";
    img.style.height = Math.round(128 * r.scale * zoom) + "px";
    box.appendChild(img);
    const lbl = document.createElement("span");
    lbl.textContent = r.label;
    wrap.appendChild(box);
    wrap.appendChild(lbl);
    refStrip.appendChild(wrap);
  }

  // Samples
  const grid = document.getElementById("sampleGrid");
  grid.innerHTML = "";
  for (const item of loadedSamples) {
    const outW = item.w > 200 ? Math.round(item.w * 0.5) : item.w;
    const outH = item.h > 200 ? Math.round(item.h * 0.5) : item.h;
    const styled = stylizeRgba(item.rgba, item.w, item.h, state, outW, outH);
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = '<div class="card-title">' + item.label + '<small>' + item.rel + ' (' + item.w + '×' + item.h + ' → ' + outW + '×' + outH + ')</small></div>';
    const pair = document.createElement("div");
    pair.className = "pair";

    const makeStage = (title, rgba, cw, ch) => {
      const stage = document.createElement("div");
      stage.className = "stage";
      const box = document.createElement("div");
      applyBg(box);
      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      c.style.width = Math.round(outW * 0.8 * zoom) + "px";
      c.style.height = Math.round(outH * 0.8 * zoom) + "px";
      const ctx = c.getContext("2d");
      ctx.putImageData(new ImageData(rgba, cw, ch), 0, 0);
      box.appendChild(c);
      const sp = document.createElement("span");
      sp.textContent = title;
      stage.appendChild(box);
      stage.appendChild(sp);
      return stage;
    };

    if (item.currentDataUri) {
      const curStage = document.createElement("div");
      curStage.className = "stage";
      const curBox = document.createElement("div");
      applyBg(curBox);
      const curImg = document.createElement("img");
      curImg.src = item.currentDataUri;
      curImg.className = "pixel";
      curImg.style.width = Math.round(outW * 0.8 * zoom) + "px";
      curImg.style.height = Math.round(outH * 0.8 * zoom) + "px";
      curBox.appendChild(curImg);
      const curSp = document.createElement("span");
      curSp.textContent = "Current in Game";
      curStage.appendChild(curBox);
      curStage.appendChild(curSp);
      pair.appendChild(curStage);
    }

    pair.appendChild(makeStage("Pristine 3D Source", item.rgba, item.w, item.h));
    pair.appendChild(makeStage("Stylized (Live)", styled, outW, outH));
    card.appendChild(pair);
    grid.appendChild(card);
  }
}

// Wire presets
const presetBar = document.getElementById("presetBar");
for (const [name, preset] of Object.entries(PRESETS)) {
  const btn = document.createElement("button");
  btn.textContent = name;
  btn.onclick = () => {
    state = { ...preset };
    syncInputsFromState();
    renderAll();
  };
  presetBar.appendChild(btn);
}

// Wire controls
for (const k of numKeys) {
  document.getElementById(k).addEventListener("input", (e) => {
    state[k] = Number(e.target.value);
    document.getElementById("v_" + k).textContent = state[k];
    renderAll();
  });
}
for (const k of boolKeys) {
  document.getElementById(k).addEventListener("change", (e) => {
    state[k] = e.target.checked;
    renderAll();
  });
}
for (const k of colorKeys) {
  document.getElementById(k).addEventListener("input", (e) => {
    state[k] = e.target.value;
    renderAll();
  });
}
document.getElementById("downscaleMode").addEventListener("change", (e) => {
  state.downscaleMode = e.target.value;
  renderAll();
});
document.getElementById("outlineThickness").addEventListener("change", (e) => {
  state.outlineThickness = Number(e.target.value);
  renderAll();
});
document.getElementById("outlineMode").addEventListener("change", (e) => {
  state.outlineMode = e.target.value;
  renderAll();
});
document.getElementById("zoomSel").addEventListener("change", (e) => {
  zoom = Number(e.target.value);
  renderAll();
});
document.getElementById("bgSel").addEventListener("change", (e) => {
  bgMode = e.target.value;
  renderAll();
});

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  setTimeout(() => { if (el.textContent === msg) el.textContent = ""; }, 2500);
}
document.getElementById("copyCli").onclick = () => {
  navigator.clipboard.writeText(document.getElementById("cliOut").value);
  showToast("Copied CLI command!");
};
document.getElementById("copyJson").onclick = () => {
  navigator.clipboard.writeText(JSON.stringify(state, null, 2));
  showToast("Copied preset JSON!");
};

// Decode embedded sample PNGs into RGBA buffers
Promise.all(SAMPLES.map(s => new Promise((res) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    res({ label: s.label, rel: s.rel, w: img.width, h: img.height, rgba: data, currentDataUri: s.currentDataUri });
  };
  img.src = s.dataUri;
}))).then(items => {
  loadedSamples.push(...items);
  syncInputsFromState();
  renderAll();
});
</script>
</body>
</html>`;

  mkdirSync(dirname(TUNER_OUT), { recursive: true });
  writeFileSync(TUNER_OUT, html, "utf8");
  console.log(`Generated interactive tuner: ${TUNER_OUT}`);
}

// ---------------- CLI Entrypoint ----------------
function parseArgs(argv) {
  const args = { tuner: false, apply: false, gitRef: null, sourceDir: null, preset: null, presetName: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--tuner") args.tuner = true;
    else if (a === "--apply") args.apply = true;
    else if (a === "--git-ref") args.gitRef = argv[++i];
    else if (a === "--source-dir") args.sourceDir = argv[++i];
    else if (a === "--preset") args.preset = JSON.parse(argv[++i]);
    else if (a === "--preset-name") args.presetName = argv[++i];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.tuner && !args.apply) {
  args.tuner = true;
}

if (args.tuner) {
  generateTunerHtml({ gitRef: args.gitRef || "HEAD", sourceDir: args.sourceDir });
}

if (args.apply) {
  const basePreset = args.presetName ? PRESETS[args.presetName] : DEFAULT_PRESET;
  if (!basePreset) {
    throw new Error(`Unknown preset name: ${args.presetName}. Available: ${Object.keys(PRESETS).join(", ")}`);
  }
  const opts = { ...basePreset, ...(args.preset || {}) };
  const files = listPngs(CATAPULT_DIR);
  const t0 = Date.now();
  const byteMap = readAllSourceBytes(files, { gitRef: args.gitRef, sourceDir: args.sourceDir });
  let count = 0;
  for (const file of files) {
    const srcBuf = byteMap.get(file);
    const { width, height, rgba } = decodePng(srcBuf);
    const { targetW, targetH } = targetSizeFor(width, height);
    const styled = stylizeRgba(rgba, width, height, opts, targetW, targetH);
    writeFileSync(file, encodePng(targetW, targetH, styled));
    count++;
  }
  const ms = Date.now() - t0;
  console.log(
    `Stylized ${count} PNGs in ${(ms / 1000).toFixed(2)}s (source=${args.sourceDir || args.gitRef || "working-tree"})`
  );
}
