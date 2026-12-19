import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import contract from "./ai-multiplayer-map-topology.json";

const root = resolve(__dirname, "../../../../../../../../../..");

interface SceneTopology {
  settings: { sceneKey: string };
  displayList: { label: string; prefabId: string; "EditorOwner.owner_id"?: string }[];
  plainObjects: { key: string }[];
}

interface TilemapTopology {
  width: number;
  height: number;
  layers: { data: number[] }[];
  tilesets: { tiles: { id: number; properties: { name: string; value: string }[] }[] }[];
}

interface MapAssetPack {
  section1: { files: { key: string }[] };
}

function frozenJson<T>(path: string, expectedDigest: string): T {
  return parseFrozenJson(readFileSync(resolve(root, path), "utf8"), expectedDigest, path) as T;
}

/** JSON text hashes use Git's LF representation, independently of local checkout line endings. */
function parseFrozenJson(text: string, expectedDigest: string, path: string) {
  const content = text.replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(content).digest("hex"), expectedDigest, `${path} changed intentionally?`);
  return JSON.parse(content);
}

test("frozen JSON hashes ignore checkout line endings while rejecting changed content", () => {
  const text = '{\n  "frozen": true\n}\n';
  const digest = createHash("sha256").update(text).digest("hex");
  assert.deepEqual(parseFrozenJson(text, digest, "fixture"), { frozen: true });
  assert.deepEqual(parseFrozenJson(text.replaceAll("\n", "\r\n"), digest, "fixture"), { frozen: true });
  assert.throws(() => parseFrozenJson(text.replace("true", "false"), digest, "fixture"), /changed intentionally/);
});

test("the open-economy scene has only two owned spawns and symmetric neutral resources", () => {
  const map = contract.maps.find((candidate) => candidate.id === "ai-open-economy");
  assert.ok(map);
  const scene = frozenJson<SceneTopology>(map.scene, map.sceneSha256);
  const tilemap = frozenJson<TilemapTopology>(map.tilemap, map.tilemapSha256);
  const pack = frozenJson<MapAssetPack>(`${map.assetPackDirectory}/${map.assetPack}`, map.assetPackSha256);
  assert.equal(scene.settings.sceneKey, "MapAiOpenEconomy");
  assert.deepEqual(
    scene.displayList.filter((entry) => entry["EditorOwner.owner_id"]).map((entry) => entry["EditorOwner.owner_id"]),
    ["1", "2"]
  );
  assert.deepEqual(
    scene.displayList.map((entry) => entry.label).sort(),
    [
      "tilemap_level_1",
      "spawn_1",
      "spawn_2",
      "tree_west_1",
      "tree_west_2",
      "stone_west",
      "minerals_west",
      "tree_east_1",
      "tree_east_2",
      "stone_east",
      "minerals_east"
    ].sort()
  );
  const objects = new Map<string, { prefabId: string }>(scene.displayList.map((entry) => [entry.label, entry]));
  for (const label of ["spawn_1", "spawn_2"]) {
    assert.equal(objects.get(label)?.prefabId, "c91c72f2-a5b5-4fea-abde-27ebfc228ae5");
  }
  for (const label of ["tree_west_1", "tree_west_2", "tree_east_1", "tree_east_2"]) {
    assert.equal(objects.get(label)?.prefabId, "ec58b20e-e04f-4bd4-8401-856e1e433f46");
  }
  for (const label of ["stone_west", "stone_east"]) {
    assert.equal(objects.get(label)?.prefabId, "e208af37-5101-4cbf-adca-93d59373fc09");
  }
  for (const label of ["minerals_west", "minerals_east"]) {
    assert.equal(objects.get(label)?.prefabId, "3ffd00fc-90c4-4b37-b00e-9cf62e16c80c");
  }
  assert.equal(tilemap.width, 50);
  assert.equal(tilemap.height, 50);
  assert.equal(tilemap.layers.length, 1);
  assert.equal(tilemap.layers[0]?.data.length, 2500);
  assert.deepEqual([...new Set(tilemap.layers[0]?.data ?? [])], [12]);
  const grass = tilemap.tilesets[0]?.tiles.find((entry) => entry.id === 11);
  assert.ok(grass?.properties.some((property) => property.name === "terrainType" && property.value === "grass"));
  assert.equal(scene.plainObjects[0]?.key, "tiles_ai_open_economy");
  assert.equal(pack.section1.files[0]?.key, "tiles_ai_open_economy");
});

test("the frozen multiplayer scene has three owned spawns and local resources without campaign actors", () => {
  const map = contract.maps.find((candidate) => candidate.id === "ai-multiplayer");
  assert.ok(map);
  const scene = frozenJson<SceneTopology>(map.scene, map.sceneSha256);
  const tilemap = frozenJson<TilemapTopology>(map.tilemap, map.tilemapSha256);
  const pack = frozenJson<MapAssetPack>(`${map.assetPackDirectory}/${map.assetPack}`, map.assetPackSha256);
  assert.equal(scene.settings.sceneKey, "MapAiMultiplayer");
  assert.deepEqual(
    scene.displayList.filter((entry) => entry["EditorOwner.owner_id"]).map((entry) => entry["EditorOwner.owner_id"]),
    ["1", "2", "3"]
  );
  assert.deepEqual(
    scene.displayList.map((entry) => entry.label).sort(),
    [
      "tilemap_level_1",
      "spawn_1",
      "spawn_2",
      "spawn_3",
      "tree_west_1",
      "tree_west_2",
      "stone_west",
      "minerals_west",
      "tree_east_1",
      "tree_east_2",
      "stone_east",
      "minerals_east",
      "tree_south",
      "stone_south",
      "minerals_south"
    ].sort()
  );
  assert.equal(tilemap.width, 50);
  assert.equal(tilemap.height, 50);
  assert.deepEqual([...new Set(tilemap.layers[0]?.data ?? [])], [12]);
  assert.equal(pack.section1.files[0]?.key, scene.plainObjects[0]?.key);
});
