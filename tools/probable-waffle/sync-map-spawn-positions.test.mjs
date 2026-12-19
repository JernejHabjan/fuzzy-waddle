import test from "node:test";
import assert from "node:assert/strict";
import { extractMapSpawnInfo, syncMapSpawnPositions, worldToIsometricTile } from "./sync-map-spawn-positions.mjs";

test("worldToIsometricTile converts Phaser isometric world coordinates to exact tile positions", () => {
  assert.deepEqual(worldToIsometricTile(96, 608, 64, 32), { x: 20, y: 18, z: 0 });
  assert.deepEqual(worldToIsometricTile(1248, 800, 64, 32), { x: 44, y: 6, z: 0 });
  assert.deepEqual(worldToIsometricTile(-848, 576, 64, 32), { x: 4.25, y: 31.75, z: 0 });
});

test("extractMapSpawnInfo reads spawns sorted by EditorOwner.owner_id and leaves Sandbox empty", () => {
  const maps = extractMapSpawnInfo();

  assert.deepEqual(maps.MapRiverCrossing.startPositionsOnTile, [
    { x: 20, y: 18, z: 0 },
    { x: 44, y: 6, z: 0 }
  ]);
  assert.deepEqual(maps.MapEmberEnclave.startPositionsOnTile, [
    { x: 4.25, y: 31.75, z: 0 },
    { x: 33.25, y: 19.75, z: 0 },
    { x: 36.25, y: 42.75, z: 0 }
  ]);
  assert.deepEqual(maps.MapSandbox.startPositionsOnTile, []);
});

test("syncMapSpawnPositions check reports generated protocol map info is in sync", () => {
  const result = syncMapSpawnPositions({ mode: "check" });
  assert.equal(result.inSync, true);
  assert.ok(result.mapCount >= 5);
});
