import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const PHASER_SRC_ROOT = join(REPO_ROOT, "libs/games/probable-waffle/phaser/src");
const SPAWN_PREFAB_PATH = join(PHASER_SRC_ROOT, "lib/prefabs/buildings/misc/Spawn.scene");
const GAME_MAPS_DIR = join(PHASER_SRC_ROOT, "lib/world/scenes/game-maps");
const MAP_ASSET_PACKS_DIR = join(PHASER_SRC_ROOT, "assets/probable-waffle/asset-packers/maps");
const GENERATED_OUTPUT_PATH = join(
  REPO_ROOT,
  "libs/games/probable-waffle/protocol/src/lib/probable-waffle/generated-map-info.ts"
);

/**
 * Converts Phaser isometric world coordinates to tile coordinates matching
 * Phaser's IsometricWorldToTileXY (tile (0,0) top-center at x = tileWidth / 2, y = 0).
 */
export function worldToIsometricTile(worldX, worldY, tileWidth, tileHeight) {
  if (tileWidth <= 0 || tileHeight <= 0) {
    throw new Error(`Invalid tile dimensions: ${tileWidth}x${tileHeight}`);
  }
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  const adjustedX = worldX - halfW;
  const tileX = (adjustedX / halfW + worldY / halfH) / 2;
  const tileY = (worldY / halfH - adjustedX / halfW) / 2;
  return {
    x: roundCoord(tileX),
    y: roundCoord(tileY),
    z: 0
  };
}

function roundCoord(value) {
  const rounded = Math.round(value * 10_000) / 10_000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function collectSpawnNodes(entries, spawnPrefabId, result = []) {
  if (!Array.isArray(entries)) return result;
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    if (entry.prefabId === spawnPrefabId) {
      result.push(entry);
    }
    if (Array.isArray(entry.list)) {
      collectSpawnNodes(entry.list, spawnPrefabId, result);
    }
  }
  return result;
}

function buildTilemapAssetIndex(assetPacksDir = MAP_ASSET_PACKS_DIR, publicRoot = PHASER_SRC_ROOT) {
  const index = new Map();
  if (!existsSync(assetPacksDir)) return index;

  for (const fileName of readdirSync(assetPacksDir)
    .filter((name) => name.endsWith(".json"))
    .sort()) {
    const pack = readJson(join(assetPacksDir, fileName));
    for (const section of Object.values(pack)) {
      if (!section || typeof section !== "object" || !Array.isArray(section.files)) continue;
      for (const file of section.files) {
        if (file?.type === "tilemapTiledJSON" && typeof file.key === "string" && typeof file.url === "string") {
          index.set(file.key, join(publicRoot, file.url));
        }
      }
    }
  }
  return index;
}

export function extractMapSpawnInfo({
  spawnPrefabPath = SPAWN_PREFAB_PATH,
  gameMapsDir = GAME_MAPS_DIR,
  assetPacksDir = MAP_ASSET_PACKS_DIR,
  publicRoot = PHASER_SRC_ROOT
} = {}) {
  const spawnPrefab = readJson(spawnPrefabPath);
  const spawnPrefabId = spawnPrefab?.id;
  if (typeof spawnPrefabId !== "string" || spawnPrefabId.length === 0) {
    throw new Error(`Missing prefab id in ${spawnPrefabPath}`);
  }

  const tilemapAssets = buildTilemapAssetIndex(assetPacksDir, publicRoot);
  const sceneFiles = readdirSync(gameMapsDir)
    .filter((name) => name.endsWith(".scene"))
    .sort();

  const maps = {};
  for (const fileName of sceneFiles) {
    const sceneKey = basename(fileName, ".scene");
    const scenePath = join(gameMapsDir, fileName);
    const scene = readJson(scenePath);
    const tilemapEntry = (scene.plainObjects ?? []).find((entry) => entry?.type === "Tilemap");
    if (!tilemapEntry || typeof tilemapEntry.key !== "string") {
      throw new Error(`${fileName}: missing plainObjects Tilemap entry`);
    }

    const tilemapPath = tilemapAssets.get(tilemapEntry.key);
    if (!tilemapPath || !existsSync(tilemapPath)) {
      throw new Error(`${fileName}: tilemap key "${tilemapEntry.key}" not found in map asset packs`);
    }

    const tilemap = readJson(tilemapPath);
    const widthTiles = tilemap.width;
    const heightTiles = tilemap.height;
    const tileWidth = tilemap.tilewidth;
    const tileHeight = tilemap.tileheight;
    if (
      !Number.isFinite(widthTiles) ||
      !Number.isFinite(heightTiles) ||
      !Number.isFinite(tileWidth) ||
      !Number.isFinite(tileHeight)
    ) {
      throw new Error(`${fileName}: invalid tilemap dimensions in ${tilemapPath}`);
    }

    const spawnNodes = collectSpawnNodes(scene.displayList, spawnPrefabId);
    const seenOwnerIds = new Set();
    const parsedSpawns = spawnNodes.map((node) => {
      const ownerId = Number.parseInt(String(node["EditorOwner.owner_id"] ?? ""), 10);
      if (!Number.isInteger(ownerId) || ownerId <= 0) {
        throw new Error(`${fileName}: Spawn "${node.label ?? "unknown"}" is missing a positive EditorOwner.owner_id`);
      }
      if (seenOwnerIds.has(ownerId)) {
        throw new Error(`${fileName}: duplicate Spawn EditorOwner.owner_id ${ownerId}`);
      }
      seenOwnerIds.add(ownerId);
      const x = typeof node.x === "number" ? node.x : 0;
      const y = typeof node.y === "number" ? node.y : 0;
      return {
        ownerId,
        tile: worldToIsometricTile(x, y, tileWidth, tileHeight)
      };
    });

    parsedSpawns.sort((a, b) => a.ownerId - b.ownerId);

    maps[sceneKey] = {
      widthTiles,
      heightTiles,
      startPositionsOnTile: parsedSpawns.map((entry) => entry.tile)
    };
  }

  return maps;
}

export function buildGeneratedMapInfoSource(maps) {
  const entries = Object.entries(maps).sort(([a], [b]) => a.localeCompare(b));
  const lines = [
    "// AUTO-GENERATED by tools/probable-waffle/sync-map-spawn-positions.mjs",
    "// Source of truth: libs/games/probable-waffle/phaser/src/lib/world/scenes/game-maps/*.scene",
    "// Run `pnpm maps:sync-spawns` after editing Spawn placements or tilemap dimensions.",
    "",
    'import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";',
    'import type { ProbableWaffleMapKey } from "./probable-waffle-map-key";',
    "",
    "export interface GeneratedProbableWaffleMapInfo {",
    "  readonly widthTiles: number;",
    "  readonly heightTiles: number;",
    "  readonly startPositionsOnTile: Vector3Simple[];",
    "}",
    "",
    "export const GeneratedProbableWaffleMapInfos: Record<ProbableWaffleMapKey, GeneratedProbableWaffleMapInfo> = {"
  ];

  entries.forEach(([sceneKey, info], entryIndex) => {
    const entryComma = entryIndex < entries.length - 1 ? "," : "";
    lines.push(`  ${sceneKey}: {`);
    lines.push(`    widthTiles: ${info.widthTiles},`);
    lines.push(`    heightTiles: ${info.heightTiles},`);
    if (info.startPositionsOnTile.length === 0) {
      lines.push("    startPositionsOnTile: []");
    } else {
      lines.push("    startPositionsOnTile: [");
      info.startPositionsOnTile.forEach((pos, posIndex) => {
        const posComma = posIndex < info.startPositionsOnTile.length - 1 ? "," : "";
        lines.push(`      { x: ${pos.x}, y: ${pos.y}, z: ${pos.z} }${posComma}`);
      });
      lines.push("    ]");
    }
    lines.push(`  }${entryComma}`);
  });

  lines.push("};");
  lines.push("");
  return lines.join("\n");
}

export function syncMapSpawnPositions({ mode = "check", outputPath = GENERATED_OUTPUT_PATH, ...extractOptions } = {}) {
  const maps = extractMapSpawnInfo(extractOptions);
  const expected = buildGeneratedMapInfoSource(maps);
  const existing = existsSync(outputPath) ? readFileSync(outputPath, "utf8").replace(/\r\n/g, "\n") : "";

  if (mode === "write") {
    writeFileSync(outputPath, expected, "utf8");
    return { inSync: true, written: true, mapCount: Object.keys(maps).length };
  }

  return {
    inSync: existing === expected,
    written: false,
    mapCount: Object.keys(maps).length
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const mode = args.has("--write") ? "write" : "check";
  const result = syncMapSpawnPositions({ mode });
  if (mode === "write") {
    console.log(`Synced map spawn positions for ${result.mapCount} maps.`);
    return;
  }
  if (!result.inSync) {
    console.error(
      "Generated map spawn positions are out of sync with Phaser map .scene files. Run `pnpm maps:sync-spawns`."
    );
    process.exitCode = 1;
    return;
  }
  console.log(`Map spawn positions verified for ${result.mapCount} maps.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
