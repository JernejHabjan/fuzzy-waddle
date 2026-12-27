#!/usr/bin/env node
/**
 * Seeds `building-damage-overlays.json` with smart, alpha-aware pre-placed
 * damage decals & looping FX for every Tivara, Skaduwee, and Shared building.
 *
 * Uses `sharp` to inspect each building's actual sprite PNG so starter overlays
 * land strictly inside opaque building pixels (never floating in empty space).
 *
 * Run:
 *   node tools/probable-waffle/damage-overlay-editor/seed-damage-overlays.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const SPRITES_ROOT = path.join(
  REPO_ROOT,
  "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/sprites/factions"
);
const OUTPUT_JSON = path.join(
  REPO_ROOT,
  "libs/games/probable-waffle/phaser/src/lib/entity/components/building/building-damage-overlays.json"
);

/**
 * Exact Level1 sprite transforms matching each Phaser prefab container's (0, 0) origin.
 */
const BUILDINGS = {
  // === Tivara ===
  Sandhold: {
    faction: "tivara",
    label: "Sandhold",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/sandhold/sandhold.png",
      x: 0,
      y: -80,
      originX: 0.5,
      originY: 0.5,
      extras: [
        { sprite: "buildings/tivara/sandhold/sandhold-crystal.png", x: 0, y: -192, originX: 0.5, originY: 0.5 }
      ]
    },
    size: "large"
  },
  AnkGuard: {
    faction: "tivara",
    label: "AnkGuard",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/ankguard/ankguard.png",
      x: 0,
      y: -55,
      originX: 0.5,
      originY: 0.5
    },
    size: "large"
  },
  Temple: {
    faction: "tivara",
    label: "Temple",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/temple/temple.png",
      x: 0,
      y: -37,
      originX: 0.5,
      originY: 0.5,
      extras: [{ sprite: "buildings/tivara/temple/temple-olival.png", x: -2, y: -13, originX: 0.5, originY: 0.5 }]
    },
    size: "medium"
  },
  WorkMill: {
    faction: "tivara",
    label: "Work Mill",
    material: "sandstone",
    preview: { sprite: "buildings/tivara/workmill/workmill.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  Olival: {
    faction: "tivara",
    label: "Olival",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/olival/olival.png",
      x: 0,
      y: -22,
      originX: 0.5,
      originY: 0.5,
      extras: [{ sprite: "buildings/tivara/olival/olival-floor.png", x: 0, y: 4, originX: 0.5, originY: 0.5 }]
    },
    size: "medium"
  },
  MiningCamp: {
    faction: "tivara",
    label: "Mining Camp",
    material: "sandstone",
    preview: { sprite: "buildings/tivara/mining_camp/mining-camp.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  TivaraGranary: {
    faction: "tivara",
    label: "Tivara Granary",
    material: "sandstone",
    preview: { sprite: "buildings/tivara/granary/tivara-granary3.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  TivaraDock: {
    faction: "tivara",
    label: "Tivara Dock",
    material: "timber",
    preview: { sprite: "buildings/tivara/dock/tivara-dock3.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  TivaraSiegeWorkshop: {
    faction: "tivara",
    label: "Tivara Siege Workshop",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/workshop/tivara-siege-workshop3.png",
      x: 0,
      y: -32,
      originX: 0.5,
      originY: 0.5
    },
    size: "medium"
  },
  HealingTotem: {
    faction: "tivara",
    label: "Healing Totem",
    material: "arcane",
    preview: {
      sprite: "buildings/skaduwee/healing_totem/healing_totem1.png",
      x: 0,
      y: -18.5,
      originX: 0.5,
      originY: 0.5
    },
    size: "small"
  },
  WatchTower: {
    faction: "tivara",
    label: "Watch Tower",
    material: "sandstone",
    preview: { sprite: "buildings/tivara/watchtower/watchtower.png", x: 0, y: 0, originX: 0.5, originY: 0.836 },
    size: "tower"
  },
  TallStoneTower: {
    faction: "tivara",
    label: "Tall Stone Tower",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/tall_stone_tower/tall_stone_tower.png",
      x: 0,
      y: 0,
      originX: 0.5,
      originY: 0.902
    },
    size: "tower"
  },
  StoneGate: {
    faction: "tivara",
    label: "Stone Gate",
    material: "sandstone",
    preview: {
      sprite: "buildings/tivara/stone_gate/stone_gate_bottom_right/stone_gate3.png",
      x: 0,
      y: 0,
      originX: 0.5,
      originY: 0.818
    },
    size: "medium"
  },
  Drawbridge: {
    faction: "tivara",
    label: "Drawbridge",
    material: "timber",
    preview: {
      sprite: "buildings/tivara/stone_gate/drawbridge/bottom_right/drawbridge_front1.png",
      x: -10,
      y: 46,
      originX: 0.5,
      originY: 0.818
    },
    size: "small"
  },
  Wall: {
    faction: "tivara",
    label: "Stone Wall",
    material: "sandstone",
    preview: { sprite: "buildings/tivara/wall/wall_full.png", x: 0, y: 0, originX: 0.5, originY: 0.827 },
    size: "wall"
  },
  Stairs: {
    faction: "tivara",
    label: "Stone Stairs",
    material: "sandstone",
    preview: { sprite: "buildings/tivara/stairs/stairs_bottom_right.png", x: 0, y: 0, originX: 0.5, originY: 0.75 },
    size: "small"
  },

  // === Skaduwee ===
  FrostForge: {
    faction: "skaduwee",
    label: "Frost Forge",
    material: "arcane",
    preview: {
      sprite: "buildings/skaduwee/frost_forge/frost_forge.png",
      x: -1,
      y: -18,
      originX: 0.5,
      originY: 0.796
    },
    size: "large"
  },
  Emberstone: {
    faction: "skaduwee",
    label: "Emberstone",
    material: "arcane",
    preview: { sprite: "buildings/skaduwee/ember_stone/ember_stone1.png", x: 0, y: -32.5, originX: 0.5, originY: 0.5 },
    size: "small",
    arcaneFlavor: "ember"
  },
  InfantryInn: {
    faction: "skaduwee",
    label: "Infantry Inn",
    material: "timber",
    preview: { sprite: "buildings/skaduwee/infantry_inn/infantry_inn.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  Owlery: {
    faction: "skaduwee",
    label: "Owlery",
    material: "froststone",
    preview: { sprite: "buildings/skaduwee/owlery/owlery.png", x: 0, y: -80, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  SkaduweeGranary: {
    faction: "skaduwee",
    label: "Frostbarn",
    material: "timber",
    preview: { sprite: "buildings/skaduwee/granary/skaduwee-granary3.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  SkaduweeDock: {
    faction: "skaduwee",
    label: "Rimehaven Dock",
    material: "timber",
    preview: { sprite: "buildings/skaduwee/dock/skaduwee-dock3.png", x: 0, y: -32, originX: 0.5, originY: 0.5 },
    size: "medium"
  },
  SkaduweeSiegeWorkshop: {
    faction: "skaduwee",
    label: "Ironfrost Siegeworks",
    material: "froststone",
    preview: {
      sprite: "buildings/skaduwee/workshop/skaduwee-siege-workshop3.png",
      x: 0,
      y: -32,
      originX: 0.5,
      originY: 0.5
    },
    size: "medium"
  },

  // === Shared ===
  WoodenWall: {
    faction: "shared",
    label: "Wooden Wall",
    material: "timber",
    preview: { sprite: "buildings/shared/wooden_wall/wall_full.png", x: 0, y: 0, originX: 0.5, originY: 0.827 },
    size: "wall"
  },
  WoodenGate: {
    faction: "shared",
    label: "Wooden Gate",
    material: "timber",
    preview: {
      sprite: "buildings/shared/wooden_gate/wooden_gate_top_left_open.png",
      x: 0,
      y: 0,
      originX: 0.5,
      originY: 0.818
    },
    size: "medium"
  },
  WoodenTower: {
    faction: "shared",
    label: "Wooden Tower",
    material: "timber",
    preview: {
      sprite: "buildings/shared/wooden_tower/wooden_tower_with_roof_base.png",
      x: 0,
      y: 0,
      originX: 0.5,
      originY: 0.879,
      extras: [
        {
          sprite: "buildings/shared/wooden_tower/wooden_tower_with_roof_only_roof.png",
          x: 0,
          y: 0,
          originX: 0.5,
          originY: 0.879
        }
      ]
    },
    size: "tower"
  },
  TallWoodenTower: {
    faction: "shared",
    label: "Tall Wooden Tower",
    material: "timber",
    preview: {
      sprite: "buildings/shared/tall_wooden_tower/tall_wooden_tower.png",
      x: 0,
      y: 0,
      originX: 0.5,
      originY: 0.913
    },
    size: "tower"
  },
  WoodenStairs: {
    faction: "shared",
    label: "Wooden Stairs",
    material: "timber",
    preview: {
      sprite: "buildings/shared/wooden_stairs/stairs_bottom_right.png",
      x: 0,
      y: 0,
      originX: 0.5,
      originY: 0.75
    },
    size: "small"
  }
};

/**
 * Loads the PNG and returns a helper that maps normalized (nx, ny) in the
 * opaque bounding box to the nearest opaque pixel in Phaser local container coordinates.
 */
async function analyzeSprite(preview) {
  const fullPath = path.join(SPRITES_ROOT, preview.sprite);
  const { data, info } = await sharp(fullPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  let minX = width,
    maxX = 0,
    minY = height,
    maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 60) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);

  const isOpaque = (px, py) => {
    const ix = Math.max(0, Math.min(width - 1, Math.round(px)));
    const iy = Math.max(0, Math.min(height - 1, Math.round(py)));
    return data[(iy * width + ix) * 4 + 3] > 80;
  };

  const toLocal = (px, py) => ({
    x: Math.round(preview.x + (px - width * preview.originX)),
    y: Math.round(preview.y + (py - height * preview.originY))
  });

  const sample = (nx, ny) => {
    const targetX = minX + bw * nx;
    const targetY = minY + bh * ny;
    if (isOpaque(targetX, targetY)) return toLocal(targetX, targetY);
    // Spiral search for nearest opaque pixel
    for (let r = 2; r <= Math.max(bw, bh); r += 3) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const px = targetX + Math.cos(ang) * r;
        const py = targetY + Math.sin(ang) * r;
        if (isOpaque(px, py)) return toLocal(px, py);
      }
    }
    return toLocal(minX + bw * 0.5, minY + bh * 0.5);
  };

  return { bw, bh, sample };
}

function buildOverlays(def, probe) {
  const items = [];
  let seq = 1;
  const add = (assetId, minTier, nx, ny, opts = {}) => {
    const pt = probe.sample(nx, ny);
    items.push({
      id: `d${seq++}`,
      assetId,
      minTier,
      ...(opts.maxTier !== undefined ? { maxTier: opts.maxTier } : {}),
      x: pt.x,
      y: pt.y,
      ...(opts.scale !== undefined && opts.scale !== 1 ? { scale: opts.scale } : {}),
      ...(opts.flipX ? { flipX: true } : {}),
      ...(opts.alpha !== undefined && opts.alpha !== 1 ? { alpha: opts.alpha } : {}),
      ...(opts.zOrder !== undefined ? { zOrder: opts.zOrder } : {})
    });
  };

  const scaleSmall = def.size === "wall" || def.size === "small" ? 0.72 : def.size === "tower" ? 0.85 : 1;
  const scaleMed = def.size === "wall" || def.size === "small" ? 0.8 : 1;

  if (def.material === "sandstone") {
    add("sandstone-crack-left", 1, 0.36, 0.58, { scale: scaleSmall, zOrder: 1 });
    if (def.size !== "wall" && def.size !== "small") {
      add("sandstone-crack-right", 1, 0.65, 0.52, { scale: scaleSmall, zOrder: 1 });
    }
    add("sandstone-breach-hole", 2, 0.54, 0.64, { scale: scaleSmall, zOrder: 2 });
    add("sandstone-rubble-base", 2, 0.42, 0.88, { scale: scaleMed, zOrder: 2 });
    add("fx-smoke-light", 2, 0.52, 0.45, { scale: scaleSmall, maxTier: 2, zOrder: 5 });

    add("sandstone-crack-large", 3, 0.32, 0.46, { scale: scaleSmall, zOrder: 3 });
    add("fx-smoke-heavy", 3, 0.5, 0.4, { scale: scaleMed, zOrder: 6 });
    if (def.size !== "wall") {
      add("fx-fire-small", 3, 0.6, 0.48, { scale: scaleSmall, zOrder: 7 });
    }
    if (def.size === "large") {
      add("sandstone-scorch", 2, 0.7, 0.66, { scale: 1, zOrder: 1 });
      add("sandstone-rubble-base", 3, 0.68, 0.86, { scale: 1, flipX: true, zOrder: 2 });
      add("fx-fire-small", 3, 0.34, 0.36, { scale: 0.9, zOrder: 7 });
    }
  } else if (def.material === "froststone") {
    add("froststone-crack-left", 1, 0.36, 0.58, { scale: scaleSmall, zOrder: 1 });
    add("froststone-crack-right", 1, 0.64, 0.54, { scale: scaleSmall, zOrder: 1 });
    add("froststone-breach-hole", 2, 0.52, 0.62, { scale: scaleSmall, zOrder: 2 });
    add("froststone-rubble-base", 2, 0.44, 0.88, { scale: scaleMed, zOrder: 2 });
    add("fx-smoke-light", 2, 0.5, 0.42, { scale: scaleSmall, maxTier: 2, zOrder: 5 });
    add("froststone-crack-large", 3, 0.34, 0.44, { scale: scaleSmall, zOrder: 3 });
    add("fx-smoke-heavy", 3, 0.48, 0.38, { scale: scaleMed, zOrder: 6 });
    add("fx-fire-small", 3, 0.62, 0.46, { scale: scaleSmall, zOrder: 7 });
  } else if (def.material === "arcane") {
    const isEmber = def.arcaneFlavor === "ember";
    const fissure = isEmber ? "froststone-ember-fissure" : "froststone-frost-fissure";
    const sparks = isEmber ? "fx-sparks-ember" : "fx-sparks-frost";
    add("froststone-crack-left", 1, 0.42, 0.58, { scale: scaleSmall, zOrder: 1 });
    add(fissure, 2, 0.56, 0.54, { scale: scaleSmall, zOrder: 2 });
    add("froststone-rubble-base", 2, 0.48, 0.88, { scale: scaleSmall, zOrder: 2 });
    add(sparks, 2, 0.5, 0.42, { scale: scaleSmall, zOrder: 6 });
    add("froststone-crack-large", 3, 0.36, 0.45, { scale: scaleSmall, zOrder: 3 });
    add("fx-smoke-heavy", 3, 0.52, 0.36, { scale: scaleMed, zOrder: 5 });
    if (def.size === "large") {
      add("froststone-ember-fissure", 3, 0.68, 0.62, { scale: 0.95, zOrder: 2 });
      add("fx-fire-small", 3, 0.34, 0.42, { scale: 0.95, zOrder: 7 });
    }
  } else if (def.material === "timber") {
    add("timber-crack-splinter", 1, 0.38, 0.6, { scale: scaleSmall, zOrder: 1 });
    add("fx-smoke-light", 1, 0.54, 0.44, { scale: scaleSmall, maxTier: 1, zOrder: 5 });
    add("timber-scorch-char", 2, 0.6, 0.56, { scale: scaleSmall, zOrder: 1 });
    add("timber-hole-broken", 2, 0.44, 0.66, { scale: scaleSmall, zOrder: 2 });
    add("fx-fire-small", 2, 0.54, 0.44, { scale: scaleSmall, maxTier: 2, zOrder: 6 });
    add("timber-debris-base", 2, 0.48, 0.88, { scale: scaleMed, zOrder: 2 });
    add("fx-fire-large", 3, 0.52, 0.46, { scale: scaleSmall, zOrder: 7 });
    add("fx-smoke-heavy", 3, 0.46, 0.34, { scale: scaleMed, zOrder: 6 });
    if (def.size !== "wall" && def.size !== "small") {
      add("fx-fire-small", 3, 0.32, 0.54, { scale: scaleSmall, zOrder: 7 });
    }
  }

  return items;
}

async function main() {
  const buildingsOut = {};
  for (const [objectName, def] of Object.entries(BUILDINGS)) {
    const probe = await analyzeSprite(def.preview);
    const overlays = buildOverlays(def, probe);
    buildingsOut[objectName] = {
      faction: def.faction,
      label: def.label,
      material: def.material,
      preview: def.preview,
      tintByTier: {
        2: 0xe6e0dc,
        3: 0xc8beb8
      },
      overlays
    };
  }

  const config = {
    version: 1,
    thresholds: {
      tier1: 0.75,
      tier2: 0.5,
      tier3: 0.25
    },
    buildings: buildingsOut
  };

  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(config, null, 2) + "\n", "utf8");
  console.log(`Seeded ${Object.keys(buildingsOut).length} buildings into ${path.relative(REPO_ROOT, OUTPUT_JSON)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
