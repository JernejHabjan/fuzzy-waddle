#!/usr/bin/env node
/**
 * Stage 1 (Issue #1019): Read-only tech-tree team-color analyzer & interactive review sheet generator.
 *
 * Scans Tivara, Skaduwee, and Shared tech-tree prefabs (including Level 2 / Level 3 rank-upgrade
 * variants), resolves source PNGs (atlas sources, standalone spritesheets, and multiatlases — never
 * generated atlases), extracts visible pixel palettes with `sharp`, buckets colors by hue with
 * perceptual luminance, merges existing `tools/assets/sprites/team-color-rules.json` triage state,
 * and writes:
 *   - tmp/team-colors/inventory.json
 *   - tmp/team-colors/review.html
 *
 * Usage:
 *   node tools/assets/sprites/analyze-team-colors.mjs
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { characterPortraitSources } from "./character-portraits.mjs";
import { readProject } from "./atlas-project.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../../..");
const gitRefIdx = process.argv.indexOf("--git-ref");
const GIT_REF = gitRefIdx >= 0 ? process.argv[gitRefIdx + 1] : null;
const PHASER_SRC = join(ROOT, "libs/games/probable-waffle/phaser/src");
const PREFABS_DIR = join(PHASER_SRC, "lib/prefabs");
const ACTOR_DEFS_PATH = join(PREFABS_DIR, "definitions/actor-definitions.ts");
const ICON_ANIMS_PATH = join(PREFABS_DIR, "icon-animations.ts");
const ASSET_PACK_DIR = join(PHASER_SRC, "assets/probable-waffle/asset-packers");
const RULES_PATH = join(ROOT, "tools/assets/sprites/team-color-rules.json");
const OUT_DIR = join(ROOT, "tmp/team-colors");

const CATEGORIES = [
  "Tivara Buildings",
  "Skaduwee Buildings",
  "Shared & Defenses",
  "Tivara Units",
  "Skaduwee Units",
  "Siege & Boats"
];

const HUE_BUCKETS = [
  "Red",
  "Orange",
  "Yellow/Gold",
  "Green",
  "Cyan/Teal",
  "Blue",
  "Purple/Magenta",
  "Brown/Tan",
  "Neutral/Gray"
];

const TEAM_COLORS = [
  { name: "Royal Blue", hex: "#2563EB" },
  { name: "Crimson Red", hex: "#DC2626" },
  { name: "Sun Gold", hex: "#EAB308" },
  { name: "Royal Purple", hex: "#9333EA" },
  { name: "Bright Teal", hex: "#0D9488" },
  { name: "Flame Orange", hex: "#EA580C" },
  { name: "Magenta Rose", hex: "#DB2777" },
  { name: "Ivory/Silver", hex: "#E2E8F0" }
];

/** Spawner wrapper prefabs that delegate world rendering to Male/Female siblings. */
const WRAPPER_FALLBACKS = {
  TivaraWorker: "TivaraWorkerMale",
  SkaduweeWorker: "SkaduweeWorkerMale"
};

/** Prefabs that have distinct Level 2 / Level 3 world sprites & icons. */
const RANK_UPGRADE_SPECS = [
  {
    baseId: "TivaraMacemanMale",
    level: 2,
    category: "Tivara Units",
    sheetPrefix: "maceman_male_lvl2_",
    idleKey: "maceman_male_lvl2_idle",
    idleFrame: 4,
    iconFrame: "character_icons/tivara/maceman_male_lvl2.png"
  },
  {
    baseId: "TivaraMacemanMale",
    level: 3,
    category: "Tivara Units",
    sheetPrefix: "maceman_male_lvl3_",
    idleKey: "maceman_male_lvl3_idle",
    idleFrame: 4,
    iconFrame: "character_icons/tivara/maceman_male_lvl3.png"
  },
  {
    baseId: "TivaraSlingshotFemale",
    level: 2,
    category: "Tivara Units",
    sheetPrefix: "slingshot_female_lvl2_",
    idleKey: "slingshot_female_lvl2_long_range_idle",
    idleFrame: 4,
    iconFrame: "character_icons/tivara/slingshot_female_lvl2.png"
  },
  {
    baseId: "TivaraSlingshotFemale",
    level: 3,
    category: "Tivara Units",
    sheetPrefix: "slingshot_female_lvl3_",
    idleKey: "slingshot_female_lvl3_long_range_idle",
    idleFrame: 4,
    iconFrame: "character_icons/tivara/slingshot_female_lvl3.png"
  },
  {
    baseId: "SkaduweeMagicianFemale",
    level: 2,
    category: "Skaduwee Units",
    sheetPrefix: "magician_female_lvl2_",
    idleKey: "magician_female_lvl2_idle",
    idleFrame: 4,
    iconFrame: "character_icons/skaduwee/magician_female_lvl2.png"
  },
  {
    baseId: "SkaduweeMagicianFemale",
    level: 3,
    category: "Skaduwee Units",
    sheetPrefix: "magician_female_lvl3_",
    idleKey: "magician_female_lvl3_idle",
    idleFrame: 4,
    iconFrame: "character_icons/skaduwee/magician_female_lvl3.png"
  },
  {
    baseId: "SkaduweeRangedFemale",
    level: 2,
    category: "Skaduwee Units",
    sheetPrefix: "ranged_female_lvl2_",
    idleKey: "ranged_female_lvl2_long_range_idle",
    idleFrame: 4,
    iconFrame: "character_icons/skaduwee/ranged_female_lvl2.png"
  },
  {
    baseId: "SkaduweeRangedFemale",
    level: 3,
    category: "Skaduwee Units",
    sheetPrefix: "ranged_female_lvl3_",
    idleKey: "ranged_female_lvl3_long_range_idle",
    idleFrame: 4,
    iconFrame: "character_icons/skaduwee/ranged_female_lvl3.png"
  },
  {
    baseId: "SkaduweeWarriorMale",
    level: 2,
    category: "Skaduwee Units",
    sheetPrefix: "warrior_male_lvl2_",
    idleKey: "warrior_male_lvl2_idle",
    idleFrame: 4,
    iconFrame: "character_icons/skaduwee/warrior_male_lvl2.png"
  },
  {
    baseId: "SkaduweeWarriorMale",
    level: 3,
    category: "Skaduwee Units",
    sheetPrefix: "warrior_male_lvl3_",
    idleKey: "warrior_male_lvl3_idle",
    idleFrame: 4,
    iconFrame: "character_icons/skaduwee/warrior_male_lvl3.png"
  },
  {
    baseId: "Ballista",
    level: 2,
    category: "Siege & Boats",
    atlasKey: "siege_weapons_ballista",
    atlasPrefix: "level2/",
    repFrame: "level2/move/s/0.png"
  },
  {
    baseId: "Catapult",
    level: 2,
    category: "Siege & Boats",
    atlasKey: "siege_weapons_catapult",
    atlasPrefix: "level2/",
    repFrame: "level2/move/s/0.png"
  }
];

const toPosix = (p) => p.split(sep).join("/");
const relRoot = (p) => (p ? toPosix(relative(ROOT, p)) : null);
const readText = (p) => readFileSync(p, "utf8");

function rgbToHex(r, g, b) {
  return (
    "#" +
    r.toString(16).padStart(2, "0") +
    g.toString(16).padStart(2, "0") +
    b.toString(16).padStart(2, "0")
  );
}

function intToHex(n) {
  return "#" + (n & 0xffffff).toString(16).padStart(6, "0");
}

function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function perceptualLuminance(r, g, b) {
  const L = 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  return Math.round(L * 1000) / 1000;
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function classifyHueBucket(r, g, b) {
  const { h, s, v } = rgbToHsv(r, g, b);
  if (s < 0.14 || v < 0.12 || (v > 0.94 && s < 0.18)) {
    return "Neutral/Gray";
  }
  if (h >= 12 && h < 48 && (v < 0.58 || s < 0.52)) {
    return "Brown/Tan";
  }
  if (h >= 345 || h < 15) return "Red";
  if (h >= 15 && h < 42) return "Orange";
  if (h >= 42 && h < 70) return "Yellow/Gold";
  if (h >= 70 && h < 165) return "Green";
  if (h >= 165 && h < 200) return "Cyan/Teal";
  if (h >= 200 && h < 255) return "Blue";
  return "Purple/Magenta";
}

function colorDist(c1, c2) {
  const dr = c1.r - c2.r;
  const dg = c1.g - c2.g;
  const db = c1.b - c2.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function hexToRgb(hex) {
  const v = parseInt(hex.replace("#", ""), 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

/** Load existing reviewed rules from tools/assets/sprites/team-color-rules.json if present. */
function loadExistingRules() {
  if (!existsSync(RULES_PATH)) return {};
  try {
    const parsed = JSON.parse(readText(RULES_PATH));
    return parsed?.prefabs ?? {};
  } catch (err) {
    console.warn(`[analyze-team-colors] Could not parse ${relRoot(RULES_PATH)}:`, err.message);
    return {};
  }
}

/** Load all TexturePacker .tps projects using the same parser as generate-sprite-atlases.mjs. */
function buildAtlasMap() {
  const tpsFiles = globSync("libs/games/probable-waffle/phaser/src/metadata/**/*.tps", { cwd: ROOT }).sort();
  const atlasMap = new Map();
  for (const rel of tpsFiles) {
    const abs = resolve(ROOT, rel);
    const project = readProject(ROOT, abs, readText(abs), readText);
    if (!project.jsonFile) continue;
    const atlasKey = basename(project.jsonFile, ".json");
    const frameMap = atlasMap.get(atlasKey) ?? new Map();
    for (const sprite of project.sprites) {
      frameMap.set(sprite.name, sprite.file);
    }
    atlasMap.set(atlasKey, frameMap);
  }
  return atlasMap;
}

/** Load standalone spritesheets, multiatlases, and images from Phaser asset packs. */
function buildAssetPackMaps() {
  const spritesheets = new Map();
  const animationFiles = new Set();
  const multiatlases = new Map();
  const images = new Map();
  const packFiles = [
    join(ASSET_PACK_DIR, "asset-pack-probable-waffle.json"),
    join(ASSET_PACK_DIR, "asset-pack-probable-waffle-gui.json")
  ];
  for (const packFile of packFiles) {
    if (!existsSync(packFile)) continue;
    const json = JSON.parse(readText(packFile));
    for (const section of Object.values(json)) {
      if (!section?.files) continue;
      for (const entry of section.files) {
        if (!entry.key || typeof entry.url !== "string") continue;
        const absPath = join(PHASER_SRC, entry.url);
        if (entry.type === "animation" && existsSync(absPath)) {
          animationFiles.add(absPath);
        } else if (entry.type === "spritesheet") {
          spritesheets.set(entry.key, {
            key: entry.key,
            absPath,
            frameWidth: entry.frameConfig?.frameWidth ?? null,
            frameHeight: entry.frameConfig?.frameHeight ?? null
          });
        } else if (entry.type === "multiatlas" && existsSync(absPath) && !toPosix(absPath).includes("/assets/probable-waffle/atlas/")) {
          try {
            const atlasJson = JSON.parse(readText(absPath));
            const baseDir = dirname(absPath);
            const frames = new Map();
            for (const tex of atlasJson.textures ?? []) {
              const imagePath = join(baseDir, tex.image);
              for (const fr of tex.frames ?? []) {
                frames.set(fr.filename, {
                  path: imagePath,
                  crop: fr.frame
                });
              }
            }
            multiatlases.set(entry.key, { key: entry.key, jsonPath: absPath, frames });
          } catch {
            // Ignore malformed multiatlas JSON
          }
        } else if (entry.type === "image") {
          images.set(entry.key, absPath);
        }
      }
    }
  }
  return { spritesheets, multiatlases, images, animationFiles };
}

/** Load animation definitions from their asset-pack entries, including character sheets. */
function buildAnimMap(animationFiles) {
  const animMap = new Map();
  for (const abs of animationFiles) {
    try {
      const json = JSON.parse(readText(abs));
      for (const anim of json.anims ?? []) {
        if (anim.key) {
          animMap.set(anim.key, anim.frames ?? []);
        }
      }
    } catch {
      // Ignore malformed JSON files if any
    }
  }
  return animMap;
}

/** Load ANIM_* constants from icon-animations.ts. */
function parseIconAnimConstants() {
  const map = new Map();
  if (!existsSync(ICON_ANIMS_PATH)) return map;
  const text = readText(ICON_ANIMS_PATH);
  for (const m of text.matchAll(/export\s+const\s+([A-Z0-9_]+)\s*=\s*["']([^"']+)["']/g)) {
    map.set(m[1], m[2]);
  }
  return map;
}

/** Discover all tech-tree / faction / shared prefabs from actor-definitions.ts. */
function discoverPrefabs() {
  const text = readText(ACTOR_DEFS_PATH);
  const imports = new Map();
  for (const m of text.matchAll(/import\s+\{\s*([^}]+)\s*\}\s+from\s+"([^"]+)"/g)) {
    const target = resolve(dirname(ACTOR_DEFS_PATH), `${m[2]}.ts`);
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/)[0].trim();
      if (name) imports.set(name, target);
    }
  }

  const prefabs = [];
  for (const m of text.matchAll(/^\s*([A-Za-z0-9_]+):\s*([a-zA-Z0-9_]+Definition)\s*,?\s*(?:\/\/.*)?$/gm)) {
    const objectName = m[1];
    const defVar = m[2];
    const defPath = imports.get(defVar);
    if (!defPath || !existsSync(defPath)) continue;
    const rel = toPosix(relative(PREFABS_DIR, defPath));
    const match = rel.match(/^(buildings|characters)\/(tivara|skaduwee|shared)\//);
    if (!match) continue;
    if (objectName === "TunnelTransitGroup") continue;

    const [, kind, faction] = match;
    let category;
    if (kind === "buildings" && faction === "tivara") {
      if (["Wall", "WatchTower", "TallStoneTower", "Stairs", "StoneGate", "Drawbridge", "WorkMill", "MiningCamp"].includes(objectName)) {
        category = "Shared & Defenses";
      } else {
        category = "Tivara Buildings";
      }
    } else if (kind === "buildings" && faction === "skaduwee") {
      category = "Skaduwee Buildings";
    } else if (kind === "buildings" && faction === "shared") {
      category = "Shared & Defenses";
    } else if (kind === "characters" && faction === "tivara") {
      category = "Tivara Units";
    } else if (kind === "characters" && faction === "skaduwee") {
      category = "Skaduwee Units";
    } else {
      category = "Siege & Boats";
    }

    prefabs.push({ objectName, defVar, defPath, kind, faction, category });
  }

  return prefabs.sort((a, b) => {
    const ci = CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category);
    if (ci !== 0) return ci;
    return a.objectName.localeCompare(b.objectName);
  });
}

function parseOwnerColors(defText) {
  const ownerMatch = defText.match(/\bowner\s*:\s*\{[\s\S]*?\bcolor\s*:\s*\[([\s\S]*?)\]/);
  if (!ownerMatch) return [];
  const colors = [];
  for (const m of ownerMatch[1].matchAll(/originalColor\s*:\s*(0x[0-9a-fA-F]+)[\s\S]*?epsilon\s*:\s*([0-9.]+)/g)) {
    const val = parseInt(m[1], 16);
    colors.push({
      originalColor: m[1],
      hex: intToHex(val),
      epsilon: Number(m[2])
    });
  }
  return colors;
}

function parseDisplayName(defText, fallback) {
  const infoBlock = defText.match(/\binfo\s*:\s*\{[\s\S]*?\bname\s*:\s*["']([^"']+)["']/);
  return infoBlock ? infoBlock[1] : fallback;
}

function parseSmallImage(defText) {
  const m = defText.match(
    /\bsmallImage\s*:\s*\{[\s\S]*?\bkey\s*:\s*["']([^"']+)["'][\s\S]*?\bframe\s*:\s*["']([^"']+)["']/
  );
  if (!m) return null;
  return { key: m[1], frame: m[2] };
}

function parsePortraitAnimRefs(defText, iconAnimConstants) {
  const m = defText.match(/\bportraitAnimation\s*:\s*\{([\s\S]*?)\}/);
  if (!m) return [];
  const keys = [];
  for (const ref of m[1].matchAll(/\b(ANIM_[A-Z0-9_]+)\b/g)) {
    const resolved = iconAnimConstants.get(ref[1]);
    if (resolved) keys.push(resolved);
  }
  return [...new Set(keys)];
}

/** Collect animation keys & frame names referenced in *_anims.ts / anims-*.ts files in the prefab directory. */
function collectAnimKeysFromDir(dir) {
  if (!existsSync(dir)) return [];
  const keys = new Set();
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && /anim/i.test(f));
  for (const f of files) {
    const text = readText(join(dir, f));
    for (const m of text.matchAll(/(?:=|\bkey\s*:)\s*["']([^"']+)["']/g)) {
      const val = m[1];
      if (!val.startsWith(".") && !val.startsWith("@") && !val.includes(".ts") && val.length > 2) {
        keys.add(val);
      }
    }
    for (const m of text.matchAll(/`([^`]*)\$\{[^}]+\}([^`]*)`/g)) {
      const prefix = m[1];
      const suffix = m[2];
      // Expand level paths and action names (skip level2/level3 here; handled as dedicated entries)
      const expansions = prefix.includes("heavy_catapult")
        ? ["idle", "move", "attack", "death"]
        : ["", "level1/"];
      for (const exp of expansions) {
        keys.add(`${prefix}${exp}${suffix}`);
      }
    }
  }
  return [...keys];
}

/** Collect texture references from .scene files in a prefab directory. */
function collectSceneTextures(dir, objectName) {
  if (!existsSync(dir)) return { mainTextures: [], allTextures: [] };
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".scene"))
    .sort((a, b) => {
      const score = (name) => {
        if (/Cursor\.scene$/i.test(name)) return 9;
        if (/Foundation/i.test(name)) return 8;
        if (/Level1\.scene$/i.test(name)) return 0;
        if (name.toLowerCase() === `${objectName.toLowerCase()}.scene`) return 0;
        if (/Level\d+\.scene$/i.test(name)) return 2;
        return 3;
      };
      return score(a) - score(b) || a.localeCompare(b);
    });

  const mainTextures = [];
  const allTextures = [];
  for (const file of files) {
    const isAux = /Cursor\.scene$/i.test(file) || /Foundation/i.test(file);
    try {
      const scene = JSON.parse(readText(join(dir, file)));
      const walk = (nodes) => {
        for (const node of nodes ?? []) {
          if (node.texture?.key) {
            const entry = {
              sceneFile: file,
              type: node.type,
              label: node.label,
              key: node.texture.key,
              frame: node.texture.frame ?? null,
              animationKey: node.animationKey ?? null
            };
            allTextures.push(entry);
            if (!isAux) mainTextures.push(entry);
          }
          if (node.list) walk(node.list);
        }
      };
      walk(scene.displayList);
    } catch {
      // ignore unparseable scenes
    }
  }
  return { mainTextures, allTextures };
}

/** Resolve a { key, frame } reference to an absolute source PNG path (or crop spec). */
const derivedPortraits = new Map(
  characterPortraitSources(ROOT).map((source) => [source.name, source])
);

function resolveTextureRef(ref, atlasMap, assetPacks) {
  if (!ref?.key) return null;
  const atlas = atlasMap.get(ref.key);
  if (atlas && ref.frame !== null && ref.frame !== undefined) {
    const found = atlas.get(String(ref.frame));
    if (found && existsSync(found)) {
      return { kind: "atlas-source", key: ref.key, frame: String(ref.frame), path: found };
    }
  }
  const portrait = ref.key === "factions" ? derivedPortraits.get(String(ref.frame)) : undefined;
  if (portrait) {
    return {
      kind: "spritesheet",
      key: portrait.sheetKey,
      frame: portrait.frame,
      path: portrait.path,
      frameWidth: portrait.frameWidth,
      frameHeight: portrait.frameHeight
    };
  }
  const ma = assetPacks.multiatlases.get(ref.key);
  if (ma && ref.frame !== null && ref.frame !== undefined) {
    const found = ma.frames.get(String(ref.frame));
    if (found && existsSync(found.path)) {
      return {
        kind: "multiatlas",
        key: ref.key,
        frame: String(ref.frame),
        path: found.path,
        crop: found.crop
      };
    }
  }
  const sheet = assetPacks.spritesheets.get(ref.key);
  if (sheet && existsSync(sheet.absPath)) {
    return {
      kind: "spritesheet",
      key: ref.key,
      frame: ref.frame !== null && ref.frame !== undefined ? Number(ref.frame) : 0,
      path: sheet.absPath,
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight
    };
  }
  const img = assetPacks.images.get(ref.key);
  if (img && existsSync(img)) {
    return { kind: "image", key: ref.key, frame: null, path: img };
  }
  return null;
}

/** Expand all atlas source PNGs sharing the exact same source folder (or matching prefix). */
function expandAtlasFrameFolder(resolvedRef, atlasMap) {
  if (!resolvedRef || resolvedRef.kind !== "atlas-source") return [];
  const dir = dirname(resolvedRef.path);
  const allFrames = atlasMap.get(resolvedRef.key);
  if (!allFrames) return [resolvedRef.path];
  const matches = [];
  for (const absPath of allFrames.values()) {
    if (dirname(absPath) === dir) matches.push(absPath);
  }
  return [...new Set(matches)].sort();
}

/** Load image (or single frame crop from spritesheet / multiatlas) into RGBA buffer + PNG data URI. */
function readImageSource(absPath) {
  if (!GIT_REF) return absPath;
  try {
    return execFileSync("git", ["show", `${GIT_REF}:${relRoot(absPath)}`], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return absPath;
  }
}

async function loadSpritePixels(spec) {
  const input = readImageSource(spec.path);
  let img = sharp(input).ensureAlpha();
  const meta = await img.metadata();
  if (spec.kind === "multiatlas" && spec.crop) {
    const { x, y, w, h } = spec.crop;
    if (x + w <= meta.width && y + h <= meta.height) {
      img = sharp(input).ensureAlpha().extract({ left: x, top: y, width: w, height: h });
    }
  } else if (spec.kind === "spritesheet" && spec.frameWidth && spec.frameHeight) {
    const cols = Math.max(1, Math.floor((meta.width ?? spec.frameWidth) / spec.frameWidth));
    const idx = Number.isFinite(spec.frame) ? spec.frame : 0;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const left = col * spec.frameWidth;
    const top = row * spec.frameHeight;
    if (left + spec.frameWidth <= meta.width && top + spec.frameHeight <= meta.height) {
      img = sharp(input)
        .ensureAlpha()
        .extract({ left, top, width: spec.frameWidth, height: spec.frameHeight });
    }
  }
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const pngBuffer = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels }
  })
    .png()
    .toBuffer();

  return {
    width: info.width,
    height: info.height,
    channels: info.channels,
    data,
    dataUri: `data:image/png;base64,${pngBuffer.toString("base64")}`
  };
}

/** Extract visible pixel palette (alpha >= 128) grouped into hue buckets with perceptual luminance. */
function analyzePalette(pixels) {
  const counts = new Map();
  let visiblePixels = 0;
  const { data, width, height, channels } = pixels;
  for (let i = 0; i < width * height * channels; i += channels) {
    const a = data[i + 3];
    if (a < 128) continue;
    visiblePixels++;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = (r << 16) | (g << 8) | b;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const bucketMap = new Map();
  for (const name of HUE_BUCKETS) bucketMap.set(name, []);

  for (const [key, count] of counts.entries()) {
    const r = (key >> 16) & 255;
    const g = (key >> 8) & 255;
    const b = key & 255;
    const hex = rgbToHex(r, g, b);
    const l = perceptualLuminance(r, g, b);
    const bucket = classifyHueBucket(r, g, b);
    bucketMap.get(bucket).push({
      hex,
      r,
      g,
      b,
      l,
      count,
      share: visiblePixels > 0 ? Math.round((count / visiblePixels) * 10000) / 100 : 0
    });
  }

  const buckets = {};
  const bucketSummary = [];
  for (const name of HUE_BUCKETS) {
    const swatches = bucketMap.get(name).sort((a, b) => b.count - a.count);
    const totalPixels = swatches.reduce((s, x) => s + x.count, 0);
    const share = visiblePixels > 0 ? Math.round((totalPixels / visiblePixels) * 10000) / 100 : 0;
    buckets[name] = { totalPixels, share, uniqueColors: swatches.length, swatches };
    if (totalPixels > 0) {
      bucketSummary.push({ bucket: name, totalPixels, share, uniqueColors: swatches.length });
    }
  }

  bucketSummary.sort((a, b) => b.totalPixels - a.totalPixels);
  return {
    visiblePixels,
    uniqueColorCount: counts.size,
    buckets,
    bucketSummary
  };
}

/** Suggest initial default selected hue buckets and heuristic status. */
function suggestClassification(objectName, category, ownerColors, palette) {
  if (objectName === "Moat") {
    return { suggestedStatus: "none", defaultBuckets: [], reason: "Moat is terrain water tile, not team-tinted." };
  }
  if (!palette) {
    return { suggestedStatus: "needs-art", defaultBuckets: [], reason: "World sprite could not be resolved." };
  }

  const nonNeutral = palette.bucketSummary.filter(
    (b) => b.bucket !== "Neutral/Gray" && b.bucket !== "Brown/Tan"
  );

  const activeOwner = ownerColors.filter((c) => c.hex !== "#000000");
  if (activeOwner.length > 0) {
    const matchedBuckets = new Set();
    let matchedPixels = 0;
    for (const oc of activeOwner) {
      const target = hexToRgb(oc.hex);
      const bName = classifyHueBucket(target.r, target.g, target.b);
      if (bName !== "Neutral/Gray" && palette.buckets[bName]?.totalPixels > 0) {
        matchedBuckets.add(bName);
        matchedPixels += palette.buckets[bName].totalPixels;
      } else {
        let best = null;
        for (const [bn, bData] of Object.entries(palette.buckets)) {
          if (bn === "Neutral/Gray") continue;
          for (const sw of bData.swatches) {
            const d = colorDist(sw, target);
            if (!best || d < best.d) best = { bn, d };
          }
        }
        if (best && best.d < 95) {
          matchedBuckets.add(best.bn);
          matchedPixels += palette.buckets[best.bn].totalPixels;
        }
      }
    }
    if (matchedBuckets.size > 0 && matchedPixels > 0) {
      const share = (matchedPixels / Math.max(1, palette.visiblePixels)) * 100;
      if (share >= 0.4) {
        return {
          suggestedStatus: "auto-convert",
          defaultBuckets: [...matchedBuckets],
          reason: `Matches owner.color (${activeOwner.map((c) => c.hex).join(", ")}) ~${share.toFixed(1)}% of visible pixels.`
        };
      }
    }
  }

  const strongAccent = nonNeutral.filter((b) => b.share >= 1.5 && b.share <= 35);
  if (strongAccent.length > 0 && category !== "Siege & Boats") {
    const top = strongAccent[0];
    return {
      suggestedStatus: "auto-convert",
      defaultBuckets: [top.bucket],
      reason: `Candidate accent cluster: ${top.bucket} (${top.share.toFixed(1)}%). Verify visually.`
    };
  }

  if (nonNeutral.length > 0) {
    return {
      suggestedStatus: "needs-art",
      defaultBuckets: [nonNeutral[0].bucket],
      reason: `No clear isolated team-color cluster (${nonNeutral[0].bucket} ${nonNeutral[0].share.toFixed(1)}%).`
    };
  }

  return {
    suggestedStatus: "needs-art",
    defaultBuckets: [],
    reason: "Mostly neutral/brown tones — likely needs team-color art pass."
  };
}

function buildReviewHtml(records, existingRuleCount) {
  const embedded = records.map((r) => ({
    id: r.objectName,
    displayName: r.displayName,
    category: r.category,
    faction: r.faction,
    rankLevel: r.rankLevel ?? 1,
    isWrapper: Boolean(r.isWrapper),
    reviewed: Boolean(r.reviewed),
    savedRule: r.savedRule ?? null,
    suggestedStatus: r.suggestedStatus,
    reason: r.reason,
    defaultBuckets: r.defaultBuckets,
    ownerColors: r.ownerColors,
    frameCount: r.frameCount,
    iconCount: r.iconCount,
    worldSource: r.representativeSprite?.sourcePath ?? null,
    worldKind: r.representativeSprite?.kind ?? null,
    worldDataUri: r.preview?.worldDataUri ?? null,
    worldWidth: r.preview?.worldWidth ?? 0,
    worldHeight: r.preview?.worldHeight ?? 0,
    icons: r.preview?.icons ?? [],
    palette: r.palette
      ? {
          visiblePixels: r.palette.visiblePixels,
          uniqueColorCount: r.palette.uniqueColorCount,
          bucketSummary: r.palette.bucketSummary,
          buckets: r.palette.buckets
        }
      : null
  }));

  const dataJson = JSON.stringify(embedded).replaceAll("</script>", "<\\/script>");
  const teamColorsJson = JSON.stringify(TEAM_COLORS);
  const categoriesJson = JSON.stringify(CATEGORIES);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Probable Waffle — Team Color Review (#1019)</title>
<style>
  :root {
    --bg: #0f172a;
    --panel: #1e293b;
    --panel-2: #0b1220;
    --border: #334155;
    --text: #e2e8f0;
    --muted: #94a3b8;
    --accent: #38bdf8;
    --ok: #22c55e;
    --warn: #f59e0b;
    --none: #64748b;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: var(--bg);
    color: var(--text);
    line-height: 1.4;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 20;
    background: rgba(15, 23, 42, 0.96);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--border);
    padding: 12px 18px;
  }
  .top-row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  h1 { font-size: 16px; margin: 0; font-weight: 700; }
  .stats { font-size: 12px; color: var(--muted); display: flex; gap: 12px; flex-wrap: wrap; margin-top: 2px; }
  .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .filter-bar { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; align-items: center; }
  button, select {
    background: #1e293b;
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 5px 10px;
    font-size: 12px;
    cursor: pointer;
  }
  button.primary { background: #0284c7; border-color: #38bdf8; color: #fff; font-weight: 600; }
  button.filter-btn.active { background: #0369a1; border-color: #38bdf8; color: #fff; font-weight: 600; }
  button:hover { filter: brightness(1.12); }
  nav {
    margin-top: 8px;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  nav a {
    font-size: 12px;
    color: var(--accent);
    text-decoration: none;
    padding: 3px 8px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--panel);
  }
  main { padding: 16px 18px 60px; max-width: 1500px; margin: 0 auto; }
  section.category { margin-bottom: 28px; }
  section.category > h2 {
    font-size: 15px;
    border-bottom: 1px solid var(--border);
    padding-bottom: 6px;
    margin: 18px 0 12px;
    color: #f8fafc;
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 12px;
    margin-bottom: 12px;
    display: grid;
    grid-template-columns: 220px 1fr;
    gap: 14px;
  }
  .card[data-status="auto-convert"] { border-left: 4px solid var(--ok); }
  .card[data-status="needs-art"] { border-left: 4px solid var(--warn); }
  .card[data-status="none"] { border-left: 4px solid var(--none); opacity: 0.78; }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
    flex-wrap: wrap;
  }
  .card-title { font-weight: 700; font-size: 14px; }
  .meta { font-size: 11px; color: var(--muted); }
  .badge {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .badge.reviewed { background: rgba(34, 197, 94, 0.16); color: #4ade80; border: 1px solid rgba(34, 197, 94, 0.45); }
  .badge.new-item { background: rgba(245, 158, 11, 0.18); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.5); }
  .badge.lvl { background: rgba(56, 189, 248, 0.16); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.4); }
  .badge.wrapper { background: rgba(148, 163, 184, 0.16); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.4); }
  .pixel-box {
    background: repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%) 50% / 12px 12px;
    border: 1px solid var(--border);
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
    min-height: 110px;
  }
  .pixel-box img, .preview-cell canvas {
    image-rendering: pixelated;
    image-rendering: crisp-edges;
    max-width: 100%;
    height: auto;
  }
  .orig-img { max-height: 150px; object-fit: contain; }
  .icons-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .icon-chip {
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 3px;
    text-align: center;
  }
  .icon-chip img { width: 40px; height: 40px; object-fit: contain; image-rendering: pixelated; display: block; }
  .preview-grid {
    display: grid;
    grid-template-columns: repeat(8, minmax(72px, 1fr));
    gap: 6px;
    margin: 8px 0 10px;
  }
  .preview-cell {
    background: repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%) 50% / 10px 10px;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 4px;
    text-align: center;
  }
  .preview-cell canvas { width: 100%; max-height: 92px; object-fit: contain; display: block; margin: 0 auto; }
  .preview-label {
    font-size: 10px;
    margin-top: 3px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    color: var(--muted);
  }
  .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; border: 1px solid rgba(255,255,255,0.4); }
  .buckets { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .bucket-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 3px 7px;
    font-size: 11px;
    cursor: pointer;
    user-select: none;
  }
  .bucket-toggle input { margin: 0; }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    margin-top: 8px;
    max-height: 86px;
    overflow-y: auto;
    padding: 4px;
    background: var(--panel-2);
    border-radius: 6px;
    border: 1px solid var(--border);
  }
  .swatch {
    width: 18px;
    height: 18px;
    border-radius: 3px;
    border: 1px solid rgba(255,255,255,0.2);
    cursor: pointer;
    position: relative;
  }
  .swatch.active {
    outline: 2px solid #38bdf8;
    outline-offset: 0px;
    z-index: 2;
    transform: scale(1.1);
  }
  .owner-badge {
    font-size: 11px;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 1px 6px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .reason { font-size: 11px; color: #cbd5e1; margin-top: 4px; }
  @media (max-width: 980px) {
    .card { grid-template-columns: 1fr; }
    .preview-grid { grid-template-columns: repeat(4, 1fr); }
  }
</style>
</head>
<body>
<header>
  <div class="top-row">
    <div>
      <h1>Probable Waffle — Team Color Review (#1019) · Pass 2</h1>
      <div class="stats" id="stats"></div>
    </div>
    <div class="actions">
      <button id="maskToggleBtn">Show Magenta Mask: OFF</button>
      <button id="copyBtn" class="primary">Copy team-color-rules.json</button>
      <button id="downloadBtn">Download JSON</button>
      <button id="resetBtn">Reset to Saved Rules</button>
    </div>
  </div>
  <div class="filter-bar" id="filterBar">
    <button class="filter-btn active" data-filter="all">All</button>
    <button class="filter-btn" data-filter="needs-review">Needs review</button>
    <button class="filter-btn" data-filter="reviewed">✓ Reviewed</button>
    <button class="filter-btn" data-filter="auto-convert">auto-convert</button>
    <button class="filter-btn" data-filter="needs-art">needs-art</button>
    <button class="filter-btn" data-filter="none">none</button>
    <span class="meta" style="margin-left:auto">Loaded ${existingRuleCount} saved entries from tools/assets/sprites/team-color-rules.json</span>
  </div>
  <nav id="catNav"></nav>
</header>
<main id="app"></main>
<script>
const ITEMS = ${dataJson};
const TEAM_COLORS = ${teamColorsJson};
const CATEGORIES = ${categoriesJson};
const STORAGE_KEY = "pw-team-color-review-${createHash("sha256").update(dataJson).digest("hex").slice(0, 12)}";

function hexToRgb(hex) {
  const v = parseInt(hex.replace("#", ""), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function srgbLin(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function lum(r, g, b) {
  return 0.2126 * srgbLin(r) + 0.7152 * srgbLin(g) + 0.0722 * srgbLin(b);
}
function clampByte(n) { return Math.max(0, Math.min(255, Math.round(n))); }

function encodeToMagentaRamp(r, g, b) {
  const rawL = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const L = Math.max(0.12, Math.min(0.88, rawL));
  if (L <= 0.5) {
    const v = clampByte(Math.max(32, Math.round((L / 0.5) * 255)));
    return [v, 0, v];
  }
  const mg = clampByte(Math.min(220, Math.round(((L - 0.5) / 0.5) * 255)));
  return [255, mg, 255];
}

function recolorMagentaPixel(r, g, b, targetRgb) {
  const L = g <= 2 ? (Math.min(r, b) / 255) * 0.5 : 0.5 + (g / 255) * 0.5;
  const [tr, tg, tb] = targetRgb;
  if (L <= 0.5) {
    const t = L / 0.5;
    const scale = 0.18 + 0.82 * t;
    return [clampByte(tr * scale), clampByte(tg * scale), clampByte(tb * scale)];
  }
  const t = (L - 0.5) / 0.5;
  const lift = t * 0.78;
  return [
    clampByte(tr + (255 - tr) * lift),
    clampByte(tg + (255 - tg) * lift),
    clampByte(tb + (255 - tb) * lift)
  ];
}

let showMask = false;

function defaultState() {
  const s = {};
  for (const item of ITEMS) {
    if (item.savedRule) {
      s[item.id] = {
        status: item.savedRule.status,
        buckets: [...(item.savedRule.sourceBuckets ?? [])],
        colors: [...new Set((item.savedRule.sourceHexColors ?? []).map((c) => c.toLowerCase()))],
        reviewed: true
      };
    } else {
      const selectedColors = [];
      if (item.palette) {
        for (const bName of item.defaultBuckets) {
          const b = item.palette.buckets[bName];
          if (b) for (const sw of b.swatches) selectedColors.push(sw.hex.toLowerCase());
        }
      }
      s[item.id] = {
        status: item.suggestedStatus,
        buckets: [...item.defaultBuckets],
        colors: [...new Set(selectedColors)],
        reviewed: false
      };
    }
  }
  return s;
}

let state = defaultState();
let activeFilter = "all";
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    for (const k of Object.keys(state)) {
      if (parsed[k]) state[k] = parsed[k];
    }
  }
} catch {}

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  updateStats();
}

function updateStats() {
  const counts = { "auto-convert": 0, "needs-art": 0, "none": 0, reviewed: 0, needsReview: 0 };
  for (const item of ITEMS) {
    const st = state[item.id];
    counts[st.status] = (counts[st.status] || 0) + 1;
    if (st.reviewed) counts.reviewed++;
    else counts.needsReview++;
  }
  document.getElementById("stats").innerHTML =
    "<span>Total: <b>" + ITEMS.length + "</b></span>" +
    "<span style='color:#4ade80'>✓ Reviewed: <b>" + counts.reviewed + "</b></span>" +
    "<span style='color:#fbbf24'>Needs review: <b>" + counts.needsReview + "</b></span>" +
    "<span>auto-convert: <b>" + counts["auto-convert"] + "</b></span>" +
    "<span>needs-art: <b>" + counts["needs-art"] + "</b></span>" +
    "<span>none: <b>" + counts["none"] + "</b></span>";
}

function buildRulesJson() {
  const rules = {};
  for (const item of ITEMS) {
    const st = state[item.id];
    rules[item.id] = {
      category: item.category,
      status: st.status,
      sourceBuckets: st.buckets,
      sourceHexColors: st.colors
    };
  }
  return JSON.stringify({ issue: 1019, teamColors: TEAM_COLORS, prefabs: rules }, null, 2);
}

const imageCache = new Map();
function getLoadedImage(dataUri) {
  if (!dataUri) return Promise.resolve(null);
  if (imageCache.has(dataUri)) return imageCache.get(dataUri);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUri;
  });
  imageCache.set(dataUri, p);
  return p;
}

async function renderPreviews(item, cardEl) {
  if (!item.worldDataUri) return;
  const img = await getLoadedImage(item.worldDataUri);
  if (!img) return;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d");
  octx.drawImage(img, 0, 0);
  const base = octx.getImageData(0, 0, w, h);
  const selected = new Set(state[item.id].colors.map((c) => c.toLowerCase()));

  let minL = 1, maxL = 0;
  for (let i = 0; i < base.data.length; i += 4) {
    if (base.data[i + 3] < 128) continue;
    const hex = "#" +
      base.data[i].toString(16).padStart(2, "0") +
      base.data[i + 1].toString(16).padStart(2, "0") +
      base.data[i + 2].toString(16).padStart(2, "0");
    if (selected.has(hex)) {
      const l = lum(base.data[i], base.data[i + 1], base.data[i + 2]);
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
  }
  const span = Math.max(0.08, maxL - minL);

  const canvases = cardEl.querySelectorAll("canvas[data-team-hex]");
  canvases.forEach((canvas, idx) => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const out = new ImageData(new Uint8ClampedArray(base.data), w, h);
    const targetRgb = hexToRgb(canvas.dataset.teamHex);
    if (selected.size > 0) {
      for (let i = 0; i < out.data.length; i += 4) {
        if (out.data[i + 3] < 128) continue;
        const r = out.data[i], g = out.data[i + 1], b = out.data[i + 2];
        const hex = "#" + r.toString(16).padStart(2, "0") + g.toString(16).padStart(2, "0") + b.toString(16).padStart(2, "0");
        if (selected.has(hex)) {
          const [mr, mg, mb] = encodeToMagentaRamp(r, g, b);
          if (showMask) {
            out.data[i] = mr;
            out.data[i + 1] = mg;
            out.data[i + 2] = mb;
          } else {
            const [nr, ng, nb] = recolorMagentaPixel(mr, mg, mb, targetRgb);
            out.data[i] = nr;
            out.data[i + 1] = ng;
            out.data[i + 2] = nb;
          }
        } else if (showMask && idx === 1) {
          // Second cell in mask mode dims non-selected pixels so the exact mask pops unmistakably
          out.data[i] = Math.round(r * 0.25);
          out.data[i + 1] = Math.round(g * 0.25);
          out.data[i + 2] = Math.round(b * 0.25);
        }
      }
    } else if (showMask && idx === 1) {
      for (let i = 0; i < out.data.length; i += 4) {
        if (out.data[i + 3] < 128) continue;
        out.data[i] = Math.round(out.data[i] * 0.25);
        out.data[i + 1] = Math.round(out.data[i + 1] * 0.25);
        out.data[i + 2] = Math.round(out.data[i + 2] * 0.25);
      }
    }
    ctx.putImageData(out, 0, 0);
  });
}

function matchesFilter(item) {
  const st = state[item.id];
  if (activeFilter === "all") return true;
  if (activeFilter === "needs-review") return !st.reviewed;
  if (activeFilter === "reviewed") return Boolean(st.reviewed);
  return st.status === activeFilter;
}

function render() {
  const app = document.getElementById("app");
  const nav = document.getElementById("catNav");
  app.innerHTML = "";
  nav.innerHTML = "";

  for (const cat of CATEGORIES) {
    const items = ITEMS.filter((i) => i.category === cat && matchesFilter(i));
    if (!items.length) continue;
    const slug = cat.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const a = document.createElement("a");
    a.href = "#" + slug;
    a.textContent = cat + " (" + items.length + ")";
    nav.appendChild(a);

    const sec = document.createElement("section");
    sec.className = "category";
    sec.id = slug;
    const h2 = document.createElement("h2");
    h2.textContent = cat + " (" + items.length + ")";
    sec.appendChild(h2);

    for (const item of items) {
      const st = state[item.id];
      const card = document.createElement("div");
      card.className = "card";
      card.dataset.status = st.status;

      const left = document.createElement("div");
      const box = document.createElement("div");
      box.className = "pixel-box";
      if (item.worldDataUri) {
        const img = document.createElement("img");
        img.className = "orig-img";
        img.src = item.worldDataUri;
        img.alt = item.id;
        img.title = item.worldSource || "";
        box.appendChild(img);
      } else {
        box.innerHTML = "<span class='meta'>No world sprite</span>";
      }
      left.appendChild(box);

      if (item.icons.length > 0) {
        const row = document.createElement("div");
        row.className = "icons-row";
        for (const ic of item.icons) {
          const chip = document.createElement("div");
          chip.className = "icon-chip";
          chip.title = ic.sourcePath;
          const im = document.createElement("img");
          im.src = ic.dataUri;
          im.alt = ic.label;
          chip.appendChild(im);
          row.appendChild(chip);
        }
        left.appendChild(row);
      }
      card.appendChild(left);

      const right = document.createElement("div");
      const head = document.createElement("div");
      head.className = "card-head";
      const titleWrap = document.createElement("div");
      let badges = st.reviewed
        ? " <span class='badge reviewed'>✓ Reviewed</span>"
        : " <span class='badge new-item'>Needs review</span>";
      if (item.rankLevel > 1) badges += " <span class='badge lvl'>LVL " + item.rankLevel + "</span>";
      if (item.isWrapper) badges += " <span class='badge wrapper'>wrapper</span>";

      titleWrap.innerHTML =
        "<span class='card-title'>" + item.id + "</span>" + badges +
        " <span class='meta'>(" + item.displayName + " · " + item.frameCount + " frames · " + item.iconCount + " icons)</span>";
      if (item.ownerColors.length > 0) {
        for (const oc of item.ownerColors) {
          titleWrap.innerHTML +=
            " <span class='owner-badge'><span class='dot' style='background:" + oc.hex + "'></span>" +
            oc.hex + " ε" + oc.epsilon + "</span>";
        }
      }
      head.appendChild(titleWrap);

      const sel = document.createElement("select");
      for (const opt of ["auto-convert", "needs-art", "none"]) {
        const o = document.createElement("option");
        o.value = opt;
        o.textContent = opt;
        if (st.status === opt) o.selected = true;
        sel.appendChild(o);
      }
      sel.addEventListener("change", () => {
        st.status = sel.value;
        card.dataset.status = sel.value;
        saveState();
      });
      head.appendChild(sel);
      right.appendChild(head);

      const reason = document.createElement("div");
      reason.className = "reason";
      reason.textContent = item.reason + (item.worldSource ? "  [" + item.worldSource + "]" : "");
      right.appendChild(reason);

      const pgrid = document.createElement("div");
      pgrid.className = "preview-grid";
      for (const tc of TEAM_COLORS) {
        const cell = document.createElement("div");
        cell.className = "preview-cell";
        const canvas = document.createElement("canvas");
        canvas.dataset.teamHex = tc.hex;
        cell.appendChild(canvas);
        const lbl = document.createElement("div");
        lbl.className = "preview-label";
        lbl.innerHTML = "<span class='dot' style='background:" + tc.hex + "'></span>" + tc.name.split(" ")[0];
        cell.appendChild(lbl);
        pgrid.appendChild(cell);
      }
      right.appendChild(pgrid);

      if (item.palette) {
        const bWrap = document.createElement("div");
        bWrap.className = "buckets";
        const swWrap = document.createElement("div");
        swWrap.className = "swatches";

        const refreshSwatches = () => {
          swWrap.innerHTML = "";
          const activeSet = new Set(st.colors.map((c) => c.toLowerCase()));
          for (const bs of item.palette.bucketSummary) {
            for (const sw of item.palette.buckets[bs.bucket].swatches.slice(0, 60)) {
              const el = document.createElement("div");
              el.className = "swatch" + (activeSet.has(sw.hex.toLowerCase()) ? " active" : "");
              el.style.background = sw.hex;
              el.title = sw.hex + " · " + bs.bucket + " · L=" + sw.l + " · " + sw.count + "px (" + sw.share + "%)";
              el.addEventListener("click", () => {
                const lower = sw.hex.toLowerCase();
                if (activeSet.has(lower)) {
                  st.colors = st.colors.filter((c) => c.toLowerCase() !== lower);
                } else {
                  st.colors.push(lower);
                }
                saveState();
                refreshSwatches();
                renderPreviews(item, card);
              });
              swWrap.appendChild(el);
            }
          }
        };

        for (const bs of item.palette.bucketSummary) {
          const lbl = document.createElement("label");
          lbl.className = "bucket-toggle";
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = st.buckets.includes(bs.bucket);
          cb.addEventListener("change", () => {
            const bColors = item.palette.buckets[bs.bucket].swatches.map((x) => x.hex.toLowerCase());
            if (cb.checked) {
              if (!st.buckets.includes(bs.bucket)) st.buckets.push(bs.bucket);
              st.colors = [...new Set([...st.colors, ...bColors])];
            } else {
              st.buckets = st.buckets.filter((x) => x !== bs.bucket);
              const rm = new Set(bColors);
              st.colors = st.colors.filter((x) => !rm.has(x.toLowerCase()));
            }
            saveState();
            refreshSwatches();
            renderPreviews(item, card);
          });
          lbl.appendChild(cb);
          const span = document.createElement("span");
          span.textContent = bs.bucket + " " + bs.share + "% (" + bs.totalPixels + "px)";
          lbl.appendChild(span);
          bWrap.appendChild(lbl);
        }

        right.appendChild(bWrap);
        right.appendChild(swWrap);
        refreshSwatches();
      }

      card.appendChild(right);
      sec.appendChild(card);
      renderPreviews(item, card);
    }

    app.appendChild(sec);
  }
  updateStats();
}

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeFilter = btn.dataset.filter;
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.toggle("active", b === btn));
    render();
  });
});

document.getElementById("copyBtn").addEventListener("click", async () => {
  await navigator.clipboard.writeText(buildRulesJson());
  const btn = document.getElementById("copyBtn");
  const prev = btn.textContent;
  btn.textContent = "Copied!";
  setTimeout(() => (btn.textContent = prev), 1400);
});
document.getElementById("downloadBtn").addEventListener("click", () => {
  const blob = new Blob([buildRulesJson()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "team-color-rules.json";
  a.click();
});
document.getElementById("maskToggleBtn").addEventListener("click", (e) => {
  showMask = !showMask;
  const btn = e.currentTarget;
  btn.textContent = showMask ? "Show Magenta Mask: ON" : "Show Magenta Mask: OFF";
  btn.style.background = showMask ? "#a21caf" : "";
  btn.style.borderColor = showMask ? "#e879f9" : "";
  btn.style.color = showMask ? "#ffffff" : "";
  render();
});
document.getElementById("resetBtn").addEventListener("click", () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  state = defaultState();
  render();
});

render();
</script>
</body>
</html>`;
}

async function analyzeOneIcon(spec) {
  const icPixels = await loadSpritePixels(spec);
  const icPalette = analyzePalette(icPixels);
  return {
    preview: {
      label: spec.label,
      sourcePath: relRoot(spec.path),
      dataUri: icPixels.dataUri
    },
    entry: {
      label: spec.label,
      key: spec.key,
      frame: spec.frame,
      sourcePath: relRoot(spec.path),
      uniqueColorCount: icPalette.uniqueColorCount,
      dominantBuckets: icPalette.bucketSummary.slice(0, 3)
    }
  };
}

async function main() {
  const atlasMap = buildAtlasMap();
  const assetPacks = buildAssetPackMaps();
  const animMap = buildAnimMap(assetPacks.animationFiles);
  const iconAnimConstants = parseIconAnimConstants();
  const existingRules = loadExistingRules();
  const prefabs = discoverPrefabs();

  const records = [];
  const byId = new Map();

  for (const prefab of prefabs) {
    const defText = readText(prefab.defPath);
    const prefabDir = dirname(prefab.defPath);
    const displayName = parseDisplayName(defText, prefab.objectName);
    const ownerColors = parseOwnerColors(defText);
    const smallImage = parseSmallImage(defText);
    const portraitAnimKeys = parsePortraitAnimRefs(defText, iconAnimConstants);

    // 1. Resolve icons (level-1 smallImage + portrait animation frames)
    const iconSpecs = [];
    const seenIconKeys = new Set();
    const addIcon = (spec, label) => {
      if (!spec?.path) return;
      const k = `${spec.path}#${spec.frame ?? ""}`;
      if (seenIconKeys.has(k)) return;
      seenIconKeys.add(k);
      iconSpecs.push({ ...spec, label });
    };

    if (smallImage) {
      const resolved = resolveTextureRef(smallImage, atlasMap, assetPacks);
      if (resolved) addIcon(resolved, "smallImage");
    }
    for (const animKey of portraitAnimKeys) {
      const frames = animMap.get(animKey) ?? [];
      for (const fr of frames) {
        const resolved = resolveTextureRef(fr, atlasMap, assetPacks);
        if (resolved) addIcon(resolved, animKey);
      }
    }

    // 2. Resolve world sprite & all animation/state source frames
    const { mainTextures, allTextures } = collectSceneTextures(prefabDir, prefab.objectName);
    const animKeys = collectAnimKeysFromDir(prefabDir);

    const frameSpecs = [];
    const seenFrameKeys = new Set();
    const addFrame = (spec) => {
      if (!spec?.path) return;
      const k = `${spec.path}#${spec.frame ?? ""}`;
      if (seenFrameKeys.has(k)) return;
      seenFrameKeys.add(k);
      frameSpecs.push(spec);
    };

    const isAuxFrame = (spec) => /foundation|ruins-flat|-floor\.png/i.test(spec.path);
    let representativeSpec = null;

    for (const tex of mainTextures) {
      const resolved = resolveTextureRef(tex, atlasMap, assetPacks);
      if (resolved) {
        if (!representativeSpec && !isAuxFrame(resolved)) representativeSpec = resolved;
        addFrame(resolved);
        if (resolved.kind === "atlas-source") {
          for (const siblingPath of expandAtlasFrameFolder(resolved, atlasMap)) {
            addFrame({ kind: "atlas-source", key: resolved.key, frame: basename(siblingPath), path: siblingPath });
          }
        }
      }
    }

    // Also resolve frames from animation keys (including direct atlas frames like VikingBoat / CommonBoat)
    const idleCandidates = [];
    for (const animKey of animKeys) {
      const frames = animMap.get(animKey) ?? [];
      for (const fr of frames) {
        const resolved = resolveTextureRef(fr, atlasMap, assetPacks);
        if (resolved) {
          addFrame(resolved);
          if (resolved.kind === "atlas-source" && prefab.category === "Siege & Boats") {
            for (const siblingPath of expandAtlasFrameFolder(resolved, atlasMap)) {
              addFrame({ kind: "atlas-source", key: resolved.key, frame: basename(siblingPath), path: siblingPath });
            }
          }
          if (/idle/i.test(animKey) && /(down|south|\/s$|_2$)/i.test(animKey)) {
            idleCandidates.push(resolved);
          }
        }
      }
      // Direct atlas frame key in units/factions (e.g. common/boat/common_boat-0.png)
      for (const atlasKey of ["units", "factions"]) {
        const direct = resolveTextureRef({ key: atlasKey, frame: animKey }, atlasMap, assetPacks);
        if (direct) {
          addFrame(direct);
          for (const siblingPath of expandAtlasFrameFolder(direct, atlasMap)) {
            addFrame({ kind: "atlas-source", key: direct.key, frame: basename(siblingPath), path: siblingPath });
          }
        }
      }
      // Direct standalone spritesheet key matching animKey
      const directSheet = assetPacks.spritesheets.get(animKey);
      if (directSheet && existsSync(directSheet.absPath)) {
        const spec = {
          kind: "spritesheet",
          key: animKey,
          frame: 0,
          path: directSheet.absPath,
          frameWidth: directSheet.frameWidth,
          frameHeight: directSheet.frameHeight
        };
        addFrame(spec);
        if (/idle/i.test(animKey)) idleCandidates.push(spec);
      }
    }

    // Note: TivaraAlchemistCarpet is tracked as its own separate entry below so rug colors never mix with the rider.

    // Auxiliary scenes (foundations, etc.)
    for (const tex of allTextures) {
      const resolved = resolveTextureRef(tex, atlasMap, assetPacks);
      if (resolved) addFrame(resolved);
    }

    if (!representativeSpec && idleCandidates.length > 0) representativeSpec = idleCandidates[0];
    if (!representativeSpec && frameSpecs.length > 0) representativeSpec = frameSpecs[0];

    // Expand sibling frames for smallImage-only buildings (TallStoneTower, TallWoodenTower, ThinIcePiranhasTrap, Field, Granary)
    if (!representativeSpec && prefab.objectName !== "Moat" && iconSpecs.length > 0 && prefab.kind === "buildings") {
      representativeSpec = iconSpecs[0];
      if (representativeSpec.kind === "atlas-source") {
        for (const siblingPath of expandAtlasFrameFolder(representativeSpec, atlasMap)) {
          addFrame({ kind: "atlas-source", key: representativeSpec.key, frame: basename(siblingPath), path: siblingPath });
        }
      }
    }

    // For BadgerTunnelHole, also ensure its burrow animation folder is counted
    if (prefab.objectName === "BadgerTunnelHole" && representativeSpec?.kind === "atlas-source") {
      for (const siblingPath of expandAtlasFrameFolder(representativeSpec, atlasMap)) {
        addFrame({ kind: "atlas-source", key: representativeSpec.key, frame: basename(siblingPath), path: siblingPath });
      }
    }

    // 3. Analyze representative world sprite palette + preview data URIs
    let palette = null;
    let worldDataUri = null;
    let worldWidth = 0;
    let worldHeight = 0;
    if (representativeSpec) {
      const pixels = await loadSpritePixels(representativeSpec);
      palette = analyzePalette(pixels);
      worldDataUri = pixels.dataUri;
      worldWidth = pixels.width;
      worldHeight = pixels.height;
    }

    const previewIcons = [];
    const iconEntries = [];
    for (const ic of iconSpecs) {
      const analyzed = await analyzeOneIcon(ic);
      previewIcons.push(analyzed.preview);
      iconEntries.push(analyzed.entry);
    }

    const savedRule = existingRules[prefab.objectName] ?? null;
    const { suggestedStatus, defaultBuckets, reason } = suggestClassification(
      prefab.objectName,
      prefab.category,
      ownerColors,
      palette
    );

    const uniqueSourceFiles = [...new Set(frameSpecs.map((f) => relRoot(f.path)).filter(Boolean))].sort();
    const record = {
      objectName: prefab.objectName,
      displayName,
      category: prefab.category,
      kind: prefab.kind,
      faction: prefab.faction,
      rankLevel: 1,
      isWrapper: Boolean(WRAPPER_FALLBACKS[prefab.objectName]),
      reviewed: Boolean(savedRule),
      savedRule,
      definitionPath: relRoot(prefab.defPath),
      ownerColors,
      suggestedStatus,
      defaultBuckets,
      reason,
      representativeSprite: representativeSpec
        ? {
            kind: representativeSpec.kind,
            key: representativeSpec.key,
            frame: representativeSpec.frame,
            sourcePath: relRoot(representativeSpec.path),
            frameWidth: representativeSpec.frameWidth ?? null,
            frameHeight: representativeSpec.frameHeight ?? null
          }
        : null,
      frameCount: uniqueSourceFiles.length,
      sourceFrames: uniqueSourceFiles,
      iconCount: iconEntries.length,
      icons: iconEntries,
      palette,
      preview: {
        worldDataUri,
        worldWidth,
        worldHeight,
        icons: previewIcons
      }
    };

    records.push(record);
    byId.set(record.objectName, record);
  }

  // Link wrapper prefabs (TivaraWorker, SkaduweeWorker) to their Male worker representative sprite
  for (const [wrapperId, targetId] of Object.entries(WRAPPER_FALLBACKS)) {
    const wRec = byId.get(wrapperId);
    const tRec = byId.get(targetId);
    if (wRec && tRec && !wRec.representativeSprite && tRec.representativeSprite) {
      wRec.representativeSprite = { ...tRec.representativeSprite };
      wRec.palette = tRec.palette;
      wRec.preview.worldDataUri = tRec.preview.worldDataUri;
      wRec.preview.worldWidth = tRec.preview.worldWidth;
      wRec.preview.worldHeight = tRec.preview.worldHeight;
      wRec.reason = `Spawner wrapper for ${targetId} / Female sibling (world preview linked to ${targetId}).`;
    }
  }

  // Add Level 2 and Level 3 rank-upgrade entries
  const rankEntriesAdded = [];
  for (const spec of RANK_UPGRADE_SPECS) {
    const baseRec = byId.get(spec.baseId);
    const id = `${spec.baseId}__lvl${spec.level}`;
    let representativeSpec = null;
    const frameFiles = [];

    if (spec.sheetPrefix) {
      for (const [key, sheet] of assetPacks.spritesheets.entries()) {
        if (key.startsWith(spec.sheetPrefix) && existsSync(sheet.absPath)) {
          frameFiles.push(relRoot(sheet.absPath));
        }
      }
      const idleSheet = assetPacks.spritesheets.get(spec.idleKey);
      if (idleSheet && existsSync(idleSheet.absPath)) {
        representativeSpec = {
          kind: "spritesheet",
          key: spec.idleKey,
          frame: spec.idleFrame ?? 0,
          path: idleSheet.absPath,
          frameWidth: idleSheet.frameWidth,
          frameHeight: idleSheet.frameHeight
        };
      }
    } else if (spec.atlasKey && spec.atlasPrefix) {
      const atlas = atlasMap.get(spec.atlasKey);
      if (atlas) {
        for (const [fName, fPath] of atlas.entries()) {
          if (fName.startsWith(spec.atlasPrefix)) frameFiles.push(relRoot(fPath));
        }
        const repPath = atlas.get(spec.repFrame);
        if (repPath && existsSync(repPath)) {
          representativeSpec = {
            kind: "atlas-source",
            key: spec.atlasKey,
            frame: spec.repFrame,
            path: repPath
          };
        }
      }
    }

    const previewIcons = [];
    const iconEntries = [];
    if (spec.iconFrame) {
      const icRef = resolveTextureRef({ key: "factions", frame: spec.iconFrame }, atlasMap, assetPacks);
      if (icRef) {
        const analyzed = await analyzeOneIcon({ ...icRef, label: `lvl${spec.level}_icon` });
        previewIcons.push(analyzed.preview);
        iconEntries.push(analyzed.entry);
      }
    }

    let palette = null;
    let worldDataUri = null;
    let worldWidth = 0;
    let worldHeight = 0;
    if (representativeSpec) {
      const pixels = await loadSpritePixels(representativeSpec);
      palette = analyzePalette(pixels);
      worldDataUri = pixels.dataUri;
      worldWidth = pixels.width;
      worldHeight = pixels.height;
    }

    const savedRule = existingRules[id] ?? null;
    const ownerColors = baseRec?.ownerColors ?? [];
    const { suggestedStatus, defaultBuckets, reason } = suggestClassification(
      id,
      spec.category,
      ownerColors,
      palette
    );

    const uniqueFiles = [...new Set(frameFiles)].sort();
    records.push({
      objectName: id,
      displayName: `${baseRec?.displayName ?? spec.baseId} (Level ${spec.level})`,
      category: spec.category,
      kind: baseRec?.kind ?? "characters",
      faction: baseRec?.faction ?? "shared",
      rankLevel: spec.level,
      isWrapper: false,
      reviewed: Boolean(savedRule),
      savedRule,
      definitionPath: baseRec?.definitionPath ?? null,
      ownerColors,
      suggestedStatus,
      defaultBuckets,
      reason: `Rank upgrade variant of ${spec.baseId}. ${reason}`,
      representativeSprite: representativeSpec
        ? {
            kind: representativeSpec.kind,
            key: representativeSpec.key,
            frame: representativeSpec.frame,
            sourcePath: relRoot(representativeSpec.path),
            frameWidth: representativeSpec.frameWidth ?? null,
            frameHeight: representativeSpec.frameHeight ?? null
          }
        : null,
      frameCount: uniqueFiles.length,
      sourceFrames: uniqueFiles,
      iconCount: iconEntries.length,
      icons: iconEntries,
      palette,
      preview: {
        worldDataUri,
        worldWidth,
        worldHeight,
        icons: previewIcons
      }
    });
    rankEntriesAdded.push(id);
  }

  // Separate entry for TivaraAlchemistCarpet so the flying rug is triaged & converted independently of the rider
  {
    const factions = atlasMap.get("factions");
    const carpetFiles = [];
    let carpetRep = null;
    if (factions) {
      for (const [fName, fPath] of factions.entries()) {
        if (fName.includes("alchemist_carpet/")) {
          carpetFiles.push(relRoot(fPath));
          if (fName.endsWith("alchemist_carpet/sw/1.png")) {
            carpetRep = { kind: "atlas-source", key: "factions", frame: fName, path: fPath };
          }
        }
      }
    }
    const carpetId = "TivaraAlchemistCarpet";
    const carpetSaved = existingRules[carpetId] ?? null;
    let carpetPalette = null;
    let carpetDataUri = null;
    let carpetW = 0;
    let carpetH = 0;
    if (carpetRep) {
      const pixels = await loadSpritePixels(carpetRep);
      carpetPalette = analyzePalette(pixels);
      carpetDataUri = pixels.dataUri;
      carpetW = pixels.width;
      carpetH = pixels.height;
    }
    const carpetSugg = suggestClassification(carpetId, "Tivara Units", [], carpetPalette);
    records.push({
      objectName: carpetId,
      displayName: "Alchemist Flying Carpet",
      category: "Tivara Units",
      kind: "characters",
      faction: "tivara",
      rankLevel: 1,
      isWrapper: false,
      reviewed: Boolean(carpetSaved),
      savedRule: carpetSaved,
      definitionPath: "libs/games/probable-waffle/phaser/src/lib/prefabs/characters/tivara/tivara-alchemist/alchemist-carpet-visual.ts",
      ownerColors: [],
      suggestedStatus: carpetSugg.suggestedStatus,
      defaultBuckets: carpetSugg.defaultBuckets,
      reason: "Separate flying carpet layer for TivaraAlchemist (12 frames in factions atlas).",
      representativeSprite: carpetRep
        ? {
            kind: carpetRep.kind,
            key: carpetRep.key,
            frame: carpetRep.frame,
            sourcePath: relRoot(carpetRep.path),
            frameWidth: null,
            frameHeight: null
          }
        : null,
      frameCount: [...new Set(carpetFiles)].length,
      sourceFrames: [...new Set(carpetFiles)].sort(),
      iconCount: 0,
      icons: [],
      palette: carpetPalette,
      preview: {
        worldDataUri: carpetDataUri,
        worldWidth: carpetW,
        worldHeight: carpetH,
        icons: []
      }
    });
  }

  // Separate entry for AnkGuardFlag so the animated AnkGuard banner/flag is triaged & converted independently
  {
    const factions = atlasMap.get("factions");
    const flagFiles = [];
    let flagRep = null;
    if (factions) {
      for (const [fName, fPath] of factions.entries()) {
        if (fName.includes("ankguard-flag/")) {
          flagFiles.push(relRoot(fPath));
          if (fName.endsWith("ankguard-flag/flag-0.png")) {
            flagRep = { kind: "atlas-source", key: "factions", frame: fName, path: fPath };
          }
        }
      }
    }
    const flagId = "AnkGuardFlag";
    const flagSaved = existingRules[flagId] ?? null;
    let flagPalette = null;
    let flagDataUri = null;
    let flagW = 0;
    let flagH = 0;
    if (flagRep) {
      const pixels = await loadSpritePixels(flagRep);
      flagPalette = analyzePalette(pixels);
      flagDataUri = pixels.dataUri;
      flagW = pixels.width;
      flagH = pixels.height;
    }
    const flagSugg = suggestClassification(flagId, "Tivara Buildings", [], flagPalette);
    records.push({
      objectName: flagId,
      displayName: "AnkGuard Flag",
      category: "Tivara Buildings",
      kind: "buildings",
      faction: "tivara",
      rankLevel: 1,
      isWrapper: false,
      reviewed: Boolean(flagSaved),
      savedRule: flagSaved,
      definitionPath: "libs/games/probable-waffle/phaser/src/lib/prefabs/buildings/tivara/AnkGuard/ank-guard.definition.ts",
      ownerColors: [],
      suggestedStatus: flagSugg.suggestedStatus,
      defaultBuckets: flagSugg.defaultBuckets,
      reason: "Separate animated flag layer for AnkGuard (2 frames in factions atlas).",
      representativeSprite: flagRep
        ? {
            kind: flagRep.kind,
            key: flagRep.key,
            frame: flagRep.frame,
            sourcePath: relRoot(flagRep.path),
            frameWidth: null,
            frameHeight: null
          }
        : null,
      frameCount: [...new Set(flagFiles)].length,
      sourceFrames: [...new Set(flagFiles)].sort(),
      iconCount: 0,
      icons: [],
      palette: flagPalette,
      preview: {
        worldDataUri: flagDataUri,
        worldWidth: flagW,
        worldHeight: flagH,
        icons: []
      }
    });
  }

  // Separate entry for SandholdCrystal so the floating crystal on top of Sandhold is triaged & converted independently
  {
    const factions = atlasMap.get("factions");
    const crystalFiles = [];
    let crystalRep = null;
    if (factions) {
      for (const [fName, fPath] of factions.entries()) {
        if (fName.endsWith("sandhold-crystal.png")) {
          crystalFiles.push(relRoot(fPath));
          crystalRep = { kind: "atlas-source", key: "factions", frame: fName, path: fPath };
        }
      }
    }
    const crystalId = "SandholdCrystal";
    const crystalSaved = existingRules[crystalId] ?? null;
    let crystalPalette = null;
    let crystalDataUri = null;
    let crystalW = 0;
    let crystalH = 0;
    if (crystalRep) {
      const pixels = await loadSpritePixels(crystalRep);
      crystalPalette = analyzePalette(pixels);
      crystalDataUri = pixels.dataUri;
      crystalW = pixels.width;
      crystalH = pixels.height;
    }
    const crystalSugg = suggestClassification(crystalId, "Tivara Buildings", [], crystalPalette);
    records.push({
      objectName: crystalId,
      displayName: "Sandhold Crystal",
      category: "Tivara Buildings",
      kind: "buildings",
      faction: "tivara",
      rankLevel: 1,
      isWrapper: false,
      reviewed: Boolean(crystalSaved),
      savedRule: crystalSaved,
      definitionPath: "libs/games/probable-waffle/phaser/src/lib/prefabs/buildings/tivara/Sandhold/sandhold.definition.ts",
      ownerColors: [],
      suggestedStatus: crystalSugg.suggestedStatus,
      defaultBuckets: crystalSugg.defaultBuckets,
      reason: "Separate floating crystal sprite on top of Sandhold.",
      representativeSprite: crystalRep
        ? {
            kind: crystalRep.kind,
            key: crystalRep.key,
            frame: crystalRep.frame,
            sourcePath: relRoot(crystalRep.path),
            frameWidth: null,
            frameHeight: null
          }
        : null,
      frameCount: [...new Set(crystalFiles)].length,
      sourceFrames: [...new Set(crystalFiles)].sort(),
      iconCount: 1,
      icons: [
        {
          kind: "atlas-source",
          key: "factions",
          frame: "building_icons/tivara/sandhold.png",
          sourcePath: "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions/building_icons/tivara/sandhold.png"
        }
      ],
      palette: crystalPalette,
      preview: {
        worldDataUri: crystalDataUri,
        worldWidth: crystalW,
        worldHeight: crystalH,
        icons: []
      }
    });
  }

  // Re-sort records by category order, keeping lvl2/lvl3 right next to their base prefab
  records.sort((a, b) => {
    const ci = CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category);
    if (ci !== 0) return ci;
    return a.objectName.localeCompare(b.objectName);
  });

  mkdirSync(OUT_DIR, { recursive: true });

  // Deduplicate parent vs child/variant ownership so a base prefab NEVER overwrites its lvl2/lvl3/flag/crystal/carpet sprites
  const CHILD_PARENT_PAIRS = [
    ["AnkGuardFlag", "AnkGuard"],
    ["SandholdCrystal", "Sandhold"],
    ["TivaraAlchemistCarpet", "TivaraAlchemist"]
  ];
  for (const r of records) {
    if (/__lvl\d+$/.test(r.objectName)) {
      CHILD_PARENT_PAIRS.push([r.objectName, r.objectName.replace(/__lvl\d+$/, "")]);
    }
  }
  const byName = new Map(records.map((r) => [r.objectName, r]));
  for (const [childName, parentName] of CHILD_PARENT_PAIRS) {
    const child = byName.get(childName);
    const parent = byName.get(parentName);
    if (!child || !parent) continue;
    const childFrames = new Set(child.sourceFrames ?? []);
    parent.sourceFrames = (parent.sourceFrames ?? []).filter((f) => !childFrames.has(f));
    parent.frameCount = parent.sourceFrames.length;
    if (/__lvl\d+$/.test(childName)) {
      const childIcons = new Set((child.icons ?? []).map((i) => i.sourcePath));
      parent.icons = (parent.icons ?? []).filter((i) => !childIcons.has(i.sourcePath));
      parent.iconCount = parent.icons.length;
    }
  }

  const reviewedCount = records.filter((r) => r.reviewed).length;
  const needsReviewCount = records.length - reviewedCount;
  const inventoryJson = {
    generatedAt: new Date().toISOString(),
    issue: 1019,
    teamColors: TEAM_COLORS,
    countsByCategory: Object.fromEntries(
      CATEGORIES.map((c) => [c, records.filter((r) => r.category === c).length])
    ),
    totalPrefabs: records.length,
    reviewedCount,
    needsReviewCount,
    rankEntriesAdded,
    unresolvedWorldSprites: records.filter((r) => !r.representativeSprite).map((r) => r.objectName),
    unresolvedIcons: records.filter((r) => r.iconCount === 0).map((r) => r.objectName),
    prefabs: records.map(({ preview: _preview, savedRule: _savedRule, ...rest }) => rest)
  };

  const inventoryPath = join(OUT_DIR, "inventory.json");
  const reviewPath = join(OUT_DIR, "review.html");
  writeFileSync(inventoryPath, JSON.stringify(inventoryJson, null, 2));
  writeFileSync(reviewPath, buildReviewHtml(records, Object.keys(existingRules).length));

  console.log(`[analyze-team-colors] Total entries: ${records.length} (Reviewed: ${reviewedCount}, Needs review: ${needsReviewCount})`);
  for (const c of CATEGORIES) {
    console.log(`  - ${c}: ${inventoryJson.countsByCategory[c]}`);
  }
  console.log(`[analyze-team-colors] Rank upgrade entries added (${rankEntriesAdded.length}): ${rankEntriesAdded.join(", ")}`);
  console.log(`[analyze-team-colors] Unresolved world sprites: ${inventoryJson.unresolvedWorldSprites.join(", ") || "none"}`);
  console.log(`[analyze-team-colors] Unresolved icons: ${inventoryJson.unresolvedIcons.join(", ") || "none"}`);
  console.log(`[analyze-team-colors] Wrote ${relRoot(inventoryPath)}`);
  console.log(`[analyze-team-colors] Wrote ${relRoot(reviewPath)}`);
}

main().catch((err) => {
  console.error("[analyze-team-colors] FAILED:", err);
  process.exitCode = 1;
});
