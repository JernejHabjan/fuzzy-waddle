#!/usr/bin/env node
/**
 * Regenerate crisp 64x64 pixel-art character portrait icons directly from each character's
 * current south-facing (front) idle frame (Issue #1019).
 *
 * Uses nearest-neighbor scaling ONLY (never bilinear/lanczos) so magenta-ramp pixels stay
 * razor-sharp and exact. Run AFTER `apply-team-color-ramp.mjs` so icons automatically carry
 * the exact same team-color magenta ramp as their world spritesheets.
 *
 * Usage:
 *   node tools/assets/sprites/generate-character-icons.mjs
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../../..");
const PHASER_SRC = join(ROOT, "libs/games/probable-waffle/phaser/src");
const ICON_ROOT = join(PHASER_SRC, "metadata/probable-waffle/sprites/factions/character_icons");
const CHAR_ROOT = join(PHASER_SRC, "assets/probable-waffle/spritesheets/characters");

const ICON_SIZE = 64;

const SPRITESHEET_ICONS = [
  // Tivara
  { src: "tivara/maceman_male/level1/maceman_male_lvl1_idle.png", frame: 4, out: "tivara/maceman_male.png" },
  { src: "tivara/maceman_male/level2/maceman_male_lvl2_idle.png", frame: 4, out: "tivara/maceman_male_lvl2.png" },
  { src: "tivara/maceman_male/level3/maceman_male_lvl3_idle.png", frame: 4, out: "tivara/maceman_male_lvl3.png" },
  { src: "tivara/slingshot_female/level1/slingshot_female_lvl1_long_range_idle.png", frame: 4, out: "tivara/slingshot_female.png" },
  { src: "tivara/slingshot_female/level2/slingshot_female_lvl2_long_range_idle.png", frame: 4, out: "tivara/slingshot_female_lvl2.png" },
  { src: "tivara/slingshot_female/level3/slingshot_female_lvl3_long_range_idle.png", frame: 4, out: "tivara/slingshot_female_lvl3.png" },
  { src: "tivara/worker_male/base_idle.png", frame: 4, out: "tivara/worker_male.png" },
  { src: "tivara/worker_female/base_idle.png", frame: 4, out: "tivara/worker_female.png" },
  { src: "tivara/worker_male/base_idle.png", frame: 4, out: "tivara/worker.png" },
  // Skaduwee
  { src: "skaduwee/warrior_male/level1/warrior_male_lvl1_idle.png", frame: 4, out: "skaduwee/warrior_male.png" },
  { src: "skaduwee/warrior_male/level2/warrior_male_lvl2_idle.png", frame: 4, out: "skaduwee/warrior_male_lvl2.png" },
  { src: "skaduwee/warrior_male/level3/warrior_male_lvl3_idle.png", frame: 4, out: "skaduwee/warrior_male_lvl3.png" },
  { src: "skaduwee/ranged_female/level1/ranged_female_lvl1_long_range_idle.png", frame: 4, out: "skaduwee/ranged_female.png" },
  { src: "skaduwee/ranged_female/level2/ranged_female_lvl2_long_range_idle.png", frame: 4, out: "skaduwee/ranged_female_lvl2.png" },
  { src: "skaduwee/ranged_female/level3/ranged_female_lvl3_long_range_idle.png", frame: 4, out: "skaduwee/ranged_female_lvl3.png" },
  { src: "skaduwee/magician_female/level1/magician_female_lvl1_idle.png", frame: 4, out: "skaduwee/magician_female.png" },
  { src: "skaduwee/magician_female/level2/magician_female_lvl2_idle.png", frame: 4, out: "skaduwee/magician_female_lvl2.png" },
  { src: "skaduwee/magician_female/level3/magician_female_lvl3_idle.png", frame: 4, out: "skaduwee/magician_female_lvl3.png" },
  { src: "skaduwee/worker_male/base_idle.png", frame: 4, out: "skaduwee/worker_male.png" },
  { src: "skaduwee/worker_female/base_idle.png", frame: 4, out: "skaduwee/worker_female.png" },
  { src: "skaduwee/worker_male/base_idle.png", frame: 4, out: "skaduwee/worker.png" }
];

async function extractSpritesheetFrame(absPath, frameIndex, frameWidth = 64, frameHeight = 64) {
  const meta = await sharp(absPath).metadata();
  const cols = Math.max(1, Math.floor((meta.width ?? frameWidth) / frameWidth));
  const col = frameIndex % cols;
  const row = Math.floor(frameIndex / cols);
  return sharp(absPath)
    .ensureAlpha()
    .extract({ left: col * frameWidth, top: row * frameHeight, width: frameWidth, height: frameHeight })
    .resize(ICON_SIZE, ICON_SIZE, { kernel: sharp.kernel.nearest, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function generateAlchemistIcon() {
  const jsonPath = join(CHAR_ROOT, "tivara/alchemist/alchemist.json");
  const pngPath = join(CHAR_ROOT, "tivara/alchemist/alchemist.png");
  if (!existsSync(jsonPath) || !existsSync(pngPath)) return null;
  const atlas = JSON.parse(readFileSync(jsonPath, "utf8"));
  const frameObj = atlas.textures?.[0]?.frames?.find((f) => f.filename === "sit/left/1.png");
  if (!frameObj?.frame) return null;
  const { x, y, w, h } = frameObj.frame;
  const outPath = join(ICON_ROOT, "tivara/alchemist.png");
  mkdirSync(dirname(outPath), { recursive: true });
  const buf = await sharp(pngPath)
    .ensureAlpha()
    .extract({ left: x, top: y, width: w, height: h })
    .resize(ICON_SIZE, ICON_SIZE, { kernel: sharp.kernel.nearest, fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
  writeFileSync(outPath, buf);
  return { out: "tivara/alchemist.png", size: `${ICON_SIZE}x${ICON_SIZE}` };
}

async function main() {
  const generated = [];
  for (const spec of SPRITESHEET_ICONS) {
    const srcPath = join(CHAR_ROOT, spec.src);
    if (!existsSync(srcPath)) {
      console.warn(`[generate-character-icons] Missing source: ${spec.src}`);
      continue;
    }
    const outPath = join(ICON_ROOT, spec.out);
    mkdirSync(dirname(outPath), { recursive: true });
    const buf = await extractSpritesheetFrame(srcPath, spec.frame);
    writeFileSync(outPath, buf);
    generated.push({ out: spec.out, size: `${ICON_SIZE}x${ICON_SIZE}` });
  }

  const alchemist = await generateAlchemistIcon();
  if (alchemist) generated.push(alchemist);

  console.log(`[generate-character-icons] Generated ${generated.length} icons (${ICON_SIZE}x${ICON_SIZE}, nearest-neighbor):`);
  for (const g of generated) console.log(`  - character_icons/${g.out} (${g.size})`);
}

main().catch((err) => {
  console.error("[generate-character-icons] FAILED:", err);
  process.exitCode = 1;
});
