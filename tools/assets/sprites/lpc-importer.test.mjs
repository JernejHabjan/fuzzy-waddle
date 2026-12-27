import { test } from "node:test";
import assert from "node:assert/strict";
import { frameRects, sourceGroups } from "./lpc-importer/layout.mjs";
import { animationDocument, buildManifest, buildModel } from "./lpc-importer/export.mjs";

test("maps universal idle and reverse slash without including the adjacent stance cells", () => {
  const idle = frameRects("maurai_universal.png", 832, 1344, "idle", true);
  assert.deepEqual(
    idle.filter(({ direction }) => direction === "south"),
    [
      { direction: "south", index: 0, size: 64, x: 576, y: 640 },
      { direction: "south", index: 1, size: 64, x: 640, y: 640 }
    ]
  );
  const reverse = frameRects("maurai_universal.png", 832, 1344, "islash", true);
  assert.deepEqual(
    reverse.slice(0, 5).map(({ x, y }) => [x, y]),
    [7, 8, 9, 10, 11].map((x) => [x * 64, 768])
  );
});

test("reads oversized weapon sheets and preserves the single undirected death row", () => {
  const slash = frameRects("maurai_slash.png", 960, 768, "slash", false);
  assert.deepEqual(slash[14], { direction: "south", index: 4, size: 192, x: 768, y: 384 });
  assert.equal(frameRects("skardin_hurt.png", 960, 192, "hurt", false)[4].direction, "any");
  assert.throws(() => frameRects("compact.png", 768, 1024, "walk", true), /default pflat LPC layout/);
});

test("keeps all Maurai appearances in one export and omits deselected source frames", () => {
  const groups = sourceGroups([
    "maurai-tivara-full-armor_slash.png",
    "maurai-tivara-basic_slash.png",
    "maurai-tivara-basic-empty_universal.png"
  ]);
  const looks = groups.map(([id]) => ({
    id,
    label: id,
    clips: new Map([
      [
        "idle",
        [
          { direction: "south", index: 0, included: false },
          { direction: "south", index: 1, included: true }
        ]
      ]
    ])
  }));
  const model = buildModel("Maurai", looks);
  const unarmed = "maurai-tivara-basic-empty";
  assert.equal(Object.keys(model.variants)[0], unarmed);
  assert.equal(model.texture, "campaign-maurai");
  assert.equal(model.anims.length, 3);
  assert.equal(model.variants[unarmed].startFrame, unarmed + "/idle/south/02.png");
  assert.deepEqual(model.anims[0].frames, [
    { key: model.texture, frame: model.variants[unarmed].startFrame, duration: 0, keyframe: false }
  ]);
  const editor = animationDocument(model.anims);
  assert.equal(editor.meta.contentType, "Phaser v3 Animations");
  assert.equal(editor.anims[0].repeat, -1);
  const manifest = buildManifest(model, new Set([unarmed + "_credits.txt", "unused.char"]), ["campaign-maurai-0.png"]);
  assert.equal(manifest.defaultLook, unarmed);
  assert.deepEqual(manifest.counts, { animations: 3, frames: 3 });
  assert.deepEqual(manifest.looks[0].appearance, { armor: "basic", equipment: "unarmed" });
  assert.deepEqual(manifest.looks[1].appearance, { armor: "basic", equipment: "equipped" });
  assert.equal(manifest.looks[0].clips.idle.south, editor.anims[0].key);
  assert.deepEqual(manifest.files.sidecars, [
    "libs/games/probable-waffle/phaser/src/metadata/probable-waffle/lpc-character-generator/campaign/maurai/" +
      unarmed +
      "_credits.txt"
  ]);
  assert.match(manifest.files.prefabScene, /\/maurai\/Maurai\.scene$/);
  assert.match(manifest.files.atlas, /\/atlas\/campaign-maurai\.json$/);
  assert.match(manifest.files.atlasPages[0], /\/atlas\/campaign-maurai-0\.png$/);
  assert.throws(
    () => buildModel("Maurai", [...looks, { id: "empty", label: "Empty look", clips: new Map() }]),
    /at least one frame for Empty look/
  );
});
