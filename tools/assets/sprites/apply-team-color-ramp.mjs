#!/usr/bin/env node
/**
 * Stage 3 (Issue #1019): Convert approved `auto-convert` source PNGs onto the canonical
 * luminance-preserving magenta team-color ramp, audit non-converted sprites for false-positive
 * magenta collisions, generate QA preview HTML, and emit the needs-art checklist.
 *
 * Usage:
 *   node tools/assets/sprites/apply-team-color-ramp.mjs
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  TEAM_COLOR_PALETTE,
  encodeToMagentaRamp,
  hexToRgb,
  isMagentaRampPixel
} from "./team-color-ramp.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../../..");
const RULES_PATH = join(ROOT, "tools/assets/sprites/team-color-rules.json");
const INVENTORY_PATH = join(ROOT, "tmp/team-colors/inventory.json");
const OUT_DIR = join(ROOT, "tmp/team-colors");
const QA_HTML_PATH = join(OUT_DIR, "qa.html");
const NEEDS_ART_MD_PATH = join(OUT_DIR, "needs-art-checklist.md");

function loadInventory() {
  if (!existsSync(INVENTORY_PATH)) {
    console.log("[apply-team-color-ramp] inventory.json missing; running analyze-team-colors.mjs...");
    execFileSync(process.execPath, [join(__dirname, "analyze-team-colors.mjs")], {
      cwd: ROOT,
      stdio: "inherit"
    });
  }
  return JSON.parse(readFileSync(INVENTORY_PATH, "utf8"));
}

function rgbKey(r, g, b) {
  return (r << 16) | (g << 8) | b;
}

/** Skip auxiliary/shared effect PNGs that should never be team-tinted by a sibling prefab. */
function isProtectedSharedAsset(relPath, ownerId) {
  const lower = relPath.toLowerCase();
  if (lower.includes("/foundation/") || lower.includes("/ruins-flat/")) return true;
  if (lower.endsWith("-floor.png")) return true;
  if (lower.endsWith("/bolt.png")) return true;
  if (lower.endsWith("/cloud-vertical.png")) return true;
  // FrostForgeLevel1.scene borrows cloud-vertical.png from infantry_inn/, pulling infantry_inn.png in as a sibling.
  if (ownerId === "FrostForge" && lower.includes("/infantry_inn/")) return true;
  // Emberstone borrows olival_small frames for a particle/visual; never let Emberstone recolor Olival's crystals.
  if (ownerId === "Emberstone" && lower.includes("/olival_small/")) return true;
  return false;
}

async function loadPreviewDataUri(spec) {
  const abs = join(ROOT, spec.sourcePath);
  if (!existsSync(abs)) return null;
  let img = sharp(abs).ensureAlpha();
  const meta = await img.metadata();
  if (spec.kind === "multiatlas" && spec.frame) {
    const jsonPath = abs.replace(/\.png$/i, ".json");
    if (existsSync(jsonPath)) {
      const ma = JSON.parse(readFileSync(jsonPath, "utf8"));
      for (const tex of ma.textures ?? []) {
        const hit = (tex.frames ?? []).find((f) => f.filename === spec.frame);
        if (hit?.frame) {
          const { x, y, w, h } = hit.frame;
          if (x + w <= meta.width && y + h <= meta.height) {
            img = sharp(abs).ensureAlpha().extract({ left: x, top: y, width: w, height: h });
          }
          break;
        }
      }
    }
  } else if (spec.kind === "spritesheet" && spec.frameWidth && spec.frameHeight) {
    const cols = Math.max(1, Math.floor((meta.width ?? spec.frameWidth) / spec.frameWidth));
    const idx = Number.isFinite(Number(spec.frame)) ? Number(spec.frame) : 0;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const left = col * spec.frameWidth;
    const top = row * spec.frameHeight;
    if (left + spec.frameWidth <= meta.width && top + spec.frameHeight <= meta.height) {
      img = sharp(abs).ensureAlpha().extract({ left, top, width: spec.frameWidth, height: spec.frameHeight });
    }
  }
  const buf = await img.png().toBuffer();
  return `data:image/png;base64,${buf.toString("base64")}`;
}

function buildQaHtml(qaItems, palette) {
  const itemsJson = JSON.stringify(qaItems).replaceAll("</script>", "<\\/script>");
  const paletteJson = JSON.stringify(palette);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Probable Waffle — Stage 3 Team Color QA (#1019)</title>
<style>
  :root { --bg: #0f172a; --panel: #1e293b; --border: #334155; --text: #e2e8f0; --muted: #94a3b8; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ui-sans-serif, system-ui, Segoe UI, Roboto, sans-serif; background: var(--bg); color: var(--text); padding: 16px 20px 60px; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  .sub { font-size: 12px; color: var(--muted); margin-bottom: 16px; }
  .card { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 12px; margin-bottom: 12px; }
  .head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; gap: 12px; flex-wrap: wrap; }
  .title { font-weight: 700; font-size: 14px; }
  .meta { font-size: 11px; color: var(--muted); }
  .row { display: grid; grid-template-columns: repeat(9, minmax(84px, 1fr)); gap: 6px; margin-bottom: 6px; }
  .cell {
    background: repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%) 50% / 10px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px;
    text-align: center;
  }
  .cell img, .cell canvas {
    image-rendering: pixelated;
    image-rendering: crisp-edges;
    max-width: 100%;
    max-height: 92px;
    object-fit: contain;
    display: block;
    margin: 0 auto;
  }
  .cell.icon img, .cell.icon canvas { max-height: 44px; }
  .lbl { font-size: 10px; color: var(--muted); margin-top: 3px; display: flex; align-items: center; justify-content: center; gap: 4px; }
  .dot { width: 8px; height: 8px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.4); display: inline-block; }
  @media (max-width: 980px) { .row { grid-template-columns: repeat(3, 1fr); } }
</style>
</head>
<body>
<h1>Probable Waffle — Stage 3 Team Color QA (#1019)</h1>
<div class="sub">Converted ${qaItems.length} auto-convert entries to canonical luminance-preserving magenta ramp. Leftmost column is the raw magenta source PNG; remaining 8 columns are live decoded previews across the curated RTS palette.</div>
<div id="app"></div>
<script>
const ITEMS = ${itemsJson};
const PALETTE = ${paletteJson};

function hexToRgb(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function clampByte(v) { return Math.max(0, Math.min(255, Math.round(v))); }
function isMagenta(r, g, b, a) {
  return a >= 128 && Math.abs(r - b) <= 2 && ((g <= 2 && Math.min(r, b) >= 32) || (Math.min(r, b) >= 253 && g <= 220));
}
function recolor(r, g, b, target) {
  const L = g <= 2 ? (Math.min(r, b) / 255) * 0.5 : 0.5 + (g / 255) * 0.5;
  const [tr, tg, tb] = target;
  if (L <= 0.5) {
    const s = 0.18 + 0.82 * (L / 0.5);
    return [clampByte(tr * s), clampByte(tg * s), clampByte(tb * s)];
  }
  const k = (L - 0.5) / 0.5;
  return [clampByte(tr + (255 - tr) * k * 0.78), clampByte(tg + (255 - tg) * k * 0.78), clampByte(tb + (255 - tb) * k * 0.78)];
}

function buildStrip(dataUri, isIcon) {
  const row = document.createElement("div");
  row.className = "row";
  const srcCell = document.createElement("div");
  srcCell.className = "cell" + (isIcon ? " icon" : "");
  const img = new Image();
  img.src = dataUri;
  srcCell.appendChild(img);
  const srcLbl = document.createElement("div");
  srcLbl.className = "lbl";
  srcLbl.innerHTML = "<span class='dot' style='background:#ff00ff'></span>Magenta";
  srcCell.appendChild(srcLbl);
  row.appendChild(srcCell);

  const canvases = PALETTE.map((tc) => {
    const cell = document.createElement("div");
    cell.className = "cell" + (isIcon ? " icon" : "");
    const c = document.createElement("canvas");
    cell.appendChild(c);
    const lbl = document.createElement("div");
    lbl.className = "lbl";
    lbl.innerHTML = "<span class='dot' style='background:" + tc.hex + "'></span>" + tc.name.split(" ")[0];
    cell.appendChild(lbl);
    row.appendChild(cell);
    return { c, rgb: hexToRgb(tc.hex) };
  });

  img.onload = () => {
    const w = img.naturalWidth, h = img.naturalHeight;
    const off = document.createElement("canvas");
    off.width = w; off.height = h;
    const octx = off.getContext("2d");
    octx.drawImage(img, 0, 0);
    const base = octx.getImageData(0, 0, w, h);
    for (const { c, rgb } of canvases) {
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      const out = new ImageData(new Uint8ClampedArray(base.data), w, h);
      for (let i = 0; i < out.data.length; i += 4) {
        if (isMagenta(out.data[i], out.data[i + 1], out.data[i + 2], out.data[i + 3])) {
          const [nr, ng, nb] = recolor(out.data[i], out.data[i + 1], out.data[i + 2], rgb);
          out.data[i] = nr; out.data[i + 1] = ng; out.data[i + 2] = nb;
        }
      }
      ctx.putImageData(out, 0, 0);
    }
  };
  return row;
}

const app = document.getElementById("app");
for (const item of ITEMS) {
  const card = document.createElement("div");
  card.className = "card";
  const head = document.createElement("div");
  head.className = "head";
  head.innerHTML =
    "<span class='title'>" + item.id + "</span>" +
    "<span class='meta'>" + item.category + " · " + item.filesConverted + " files · " + item.pixelsConverted + " px converted</span>";
  card.appendChild(head);
  if (item.worldDataUri) card.appendChild(buildStrip(item.worldDataUri, false));
  for (const icUri of item.iconDataUris) card.appendChild(buildStrip(icUri, true));
  app.appendChild(card);
}
</script>
</body>
</html>`;
}

function buildNeedsArtChecklist(needsArtItems) {
  const lines = [
    "# Needs-Art Checklist — Issue #1019 (Team Colors)",
    "",
    `Total \`needs-art\` entries: **${needsArtItems.length}**`,
    "",
    "Each entry below was excluded from automatic magenta-ramp conversion and needs a manual artist pass (or explicit team-color banner/sash/stripe mask) before runtime shader recoloring.",
    ""
  ];
  for (const item of needsArtItems) {
    lines.push(`## ${item.objectName} (${item.category})`);
    lines.push(`- **Display name:** ${item.displayName}`);
    lines.push(`- **World frames (${item.sourceFrames.length}):**`);
    if (item.sourceFrames.length === 0) {
      lines.push("  - _(none resolved)_");
    } else {
      for (const f of item.sourceFrames.slice(0, 12)) {
        lines.push(`  - \`${f}\``);
      }
      if (item.sourceFrames.length > 12) {
        lines.push(`  - _...and ${item.sourceFrames.length - 12} more files_`);
      }
    }
    if (item.icons.length > 0) {
      lines.push(`- **Icons (${item.icons.length}):**`);
      for (const ic of item.icons) {
        lines.push(`  - \`${ic.sourcePath}\``);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

async function main() {
  const rulesDoc = JSON.parse(readFileSync(RULES_PATH, "utf8"));
  const rules = rulesDoc.prefabs ?? {};
  const inventory = loadInventory();
  const invById = new Map(inventory.prefabs.map((p) => [p.objectName, p]));

  // Aggregate target RGB sets per unique PNG path (prevents double-writing shared files)
  const filePlans = new Map(); // relPath -> { colorSet: Set<number>, owners: Set<string> }
  const autoEntries = [];
  const needsArtEntries = [];
  const skippedOverlaps = [];

  for (const [id, rule] of Object.entries(rules)) {
    const inv = invById.get(id);
    if (!inv) continue;
    if (rule.status === "needs-art") {
      needsArtEntries.push(inv);
      continue;
    }
    if (rule.status !== "auto-convert" || !rule.sourceHexColors?.length) continue;

    autoEntries.push({ id, rule, inv });
    // Wrapper prefabs share Male/Female world sprites & their icon is already covered or standalone
    const colorKeys = rule.sourceHexColors.map((hex) => {
      const [r, g, b] = hexToRgb(hex);
      return rgbKey(r, g, b);
    });

    const candidateFiles = [];
    if (!inv.isWrapper) {
      for (const f of inv.sourceFrames ?? []) candidateFiles.push(f);
    }
    for (const ic of inv.icons ?? []) {
      if (ic?.sourcePath) candidateFiles.push(ic.sourcePath);
    }

    for (const relPath of new Set(candidateFiles)) {
      if (isProtectedSharedAsset(relPath, id)) {
        skippedOverlaps.push({ id, relPath });
        continue;
      }
      const plan = filePlans.get(relPath) ?? { colorSet: new Set(), owners: new Set() };
      for (const ck of colorKeys) plan.colorSet.add(ck);
      plan.owners.add(id);
      filePlans.set(relPath, plan);
    }
  }

  // Convert each planned PNG once (idempotent: already-magenta pixels are skipped)
  let filesModified = 0;
  let totalPixelsConverted = 0;
  const perFileStats = new Map();

  for (const [relPath, plan] of [...filePlans.entries()].sort()) {
    const absPath = join(ROOT, relPath);
    if (!existsSync(absPath)) continue;

    const { data, info } = await sharp(absPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let converted = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Idempotency guard: leave already-magenta-ramp pixels untouched
      if (isMagentaRampPixel(r, g, b, a)) continue;
      if (plan.colorSet.has(rgbKey(r, g, b))) {
        const [mr, mg, mb] = encodeToMagentaRamp(r, g, b);
        data[i] = mr;
        data[i + 1] = mg;
        data[i + 2] = mb;
        converted++;
      }
    }

    perFileStats.set(relPath, converted);
    if (converted > 0) {
      const outBuf = await sharp(data, {
        raw: { width: info.width, height: info.height, channels: info.channels }
      })
        .png({ compressionLevel: 9 })
        .toBuffer();
      writeFileSync(absPath, outBuf);
      filesModified++;
      totalPixelsConverted += converted;
    }
  }

  // Audit all non-auto-convert PNGs for pre-existing magenta-ramp collisions
  const touchedFiles = new Set(filePlans.keys());
  const nonAutoFiles = new Set();
  for (const p of inventory.prefabs) {
    const st = rules[p.objectName]?.status;
    if (st === "auto-convert") continue;
    for (const f of p.sourceFrames ?? []) {
      if (!touchedFiles.has(f)) nonAutoFiles.add(f);
    }
    for (const ic of p.icons ?? []) {
      if (ic?.sourcePath && !touchedFiles.has(ic.sourcePath)) nonAutoFiles.add(ic.sourcePath);
    }
  }

  const collisions = [];
  for (const relPath of [...nonAutoFiles].sort()) {
    const absPath = join(ROOT, relPath);
    if (!existsSync(absPath)) continue;
    const { data, info } = await sharp(absPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let count = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      if (isMagentaRampPixel(data[i], data[i + 1], data[i + 2], data[i + 3])) count++;
    }
    if (count > 0) collisions.push({ relPath, pixels: count });
  }

  // Build QA preview HTML (reads freshly converted PNGs!)
  const qaItems = [];
  for (const { id, inv } of autoEntries) {
    const ownedFiles = [
      ...(!inv.isWrapper ? inv.sourceFrames ?? [] : []),
      ...(inv.icons ?? []).map((ic) => ic.sourcePath)
    ].filter((f) => filePlans.has(f));
    const uniqueOwned = [...new Set(ownedFiles)];
    const pxCount = uniqueOwned.reduce((s, f) => s + (perFileStats.get(f) ?? 0), 0);
    const filesWithChanges = uniqueOwned.filter((f) => (perFileStats.get(f) ?? 0) > 0).length;

    const worldDataUri = inv.representativeSprite ? await loadPreviewDataUri(inv.representativeSprite) : null;
    const iconDataUris = [];
    for (const ic of inv.icons ?? []) {
      if (!ic?.sourcePath) continue;
      const uri = await loadPreviewDataUri({ kind: "atlas-source", sourcePath: ic.sourcePath });
      if (uri) iconDataUris.push(uri);
    }

    qaItems.push({
      id,
      category: inv.category,
      filesConverted: filesWithChanges,
      pixelsConverted: pxCount,
      worldDataUri,
      iconDataUris
    });
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(QA_HTML_PATH, buildQaHtml(qaItems, TEAM_COLOR_PALETTE));
  writeFileSync(NEEDS_ART_MD_PATH, buildNeedsArtChecklist(needsArtEntries));

  console.log(`[apply-team-color-ramp] Auto-convert entries: ${autoEntries.length}`);
  console.log(`[apply-team-color-ramp] PNG files scanned: ${filePlans.size}`);
  console.log(`[apply-team-color-ramp] PNG files modified: ${filesModified}`);
  console.log(`[apply-team-color-ramp] Total pixels converted: ${totalPixelsConverted}`);
  console.log(`[apply-team-color-ramp] Skipped shared/protected files: ${skippedOverlaps.length}`);
  for (const s of skippedOverlaps) console.log(`  - skipped (${s.id}): ${s.relPath}`);
  console.log(`[apply-team-color-ramp] False-positive magenta collisions on non-converted PNGs: ${collisions.length}`);
  for (const c of collisions) console.log(`  - COLLISION: ${c.relPath} (${c.pixels} px)`);
  console.log(`[apply-team-color-ramp] Wrote tmp/team-colors/qa.html`);
  console.log(`[apply-team-color-ramp] Wrote tmp/team-colors/needs-art-checklist.md`);
}

main().catch((err) => {
  console.error("[apply-team-color-ramp] FAILED:", err);
  process.exitCode = 1;
});
