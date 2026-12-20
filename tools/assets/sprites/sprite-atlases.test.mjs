import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { generateAtlases } from "./generate-sprite-atlases.mjs";
import { packSprites } from "./pack-sprites.mjs";

async function spritePng(red) {
  const pixels = Buffer.alloc(5 * 5 * 4);
  pixels.set([red, 0, 0, 255], (2 * 5 + 2) * 4);
  return sharp(pixels, { raw: { width: 5, height: 5, channels: 4 } })
    .png()
    .toBuffer();
}

test("regenerates only when source contents change or an output is missing", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "sprite-atlases-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const src = join(root, "libs", "games", "test", "gameplay", "src");
  const metadata = join(src, "metadata", "test");
  const projectFile = new URL(
    "../../../libs/games/fly-squasher/gameplay/src/metadata/fly-squasher/scenes/texture-packer-croissants.tps",
    import.meta.url
  );
  const config = (await readFile(projectFile, "utf8")).replace(
    "../../../assets/fly-squasher/spritesheets/scenes/croissants-spritesheet.json",
    "../../assets/test/sprites.json"
  );
  await mkdir(join(metadata, "croissants"), { recursive: true });
  await writeFile(join(root, "pnpm-lock.yaml"), "");
  await writeFile(join(metadata, "sprites.tps"), config);
  const source = join(metadata, "croissants", "test.png");
  const output = join(src, "assets", "test", "sprites.png");
  await writeFile(source, await spritePng(255));
  assert.deepEqual(await generateAtlases(root), { rebuilt: 1, cached: 0 });
  const initial = await readFile(output);
  assert.deepEqual(await generateAtlases(root), { rebuilt: 0, cached: 1 });

  await writeFile(source, await spritePng(128));
  assert.deepEqual(await generateAtlases(root), { rebuilt: 1, cached: 0 });
  assert.notDeepEqual(await readFile(output), initial);
  await rm(output);
  assert.deepEqual(await generateAtlases(root), { rebuilt: 1, cached: 0 });
  const { textures } = JSON.parse(await readFile(join(src, "assets", "test", "sprites.json"), "utf8"));
  assert.equal(textures[0].frames[0].filename, "croissants/test");
});

test("preserves trim and pivots, extrudes edge pixels and writes multipack pages", async () => {
  const sprites = await Promise.all(
    [100, 200].map(async (red) => ({ name: `${red}.png`, bytes: await spritePng(red) }))
  );
  const pivot = { x: 0.25, y: 0.75 };
  const [first, second, manifest] = await packSprites({
    sprites,
    imageFile: "atlas.png",
    jsonFile: "atlas.json",
    maxWidth: 3,
    maxHeight: 3,
    extrude: 1,
    threshold: 1,
    margin: 0,
    padding: 0,
    border: 0,
    multiPack: true,
    pivots: { individual: new Map(), default: pivot }
  });
  const { textures } = JSON.parse(manifest.bytes);
  assert.deepEqual(
    textures.map(({ image }) => image),
    ["atlas-0.png", "atlas-1.png"]
  );
  assert.deepEqual(textures.flatMap(({ frames }) => frames.map(({ filename }) => filename)).sort(), [
    "100.png",
    "200.png"
  ]);
  for (const [index, output] of [first, second].entries()) {
    const { filename, frame, sourceSize, spriteSourceSize, ...info } = textures[index].frames[0];
    assert.deepEqual(frame, { x: 1, y: 1, w: 1, h: 1 });
    assert.deepEqual(sourceSize, { w: 5, h: 5 });
    assert.deepEqual(spriteSourceSize, { x: 2, y: 2, w: 1, h: 1 });
    assert.deepEqual(info, { rotated: false, trimmed: true, anchor: pivot });
    const red = Number.parseInt(filename, 10);
    const pixels = await sharp(output.bytes).raw().toBuffer();
    assert.deepEqual(pixels, Buffer.from(Array.from({ length: 9 }, () => [red, 0, 0, 255]).flat()));
  }
});

test("places tiles in ID order across rows", async () => {
  const sprites = await Promise.all(
    [100, 150, 200].map(async (red) => ({ name: `${red}.png`, bytes: await spritePng(red) }))
  );
  const [sheet] = await packSprites({
    sprites,
    imageFile: "tiles.png",
    tileset: { width: 5, height: 5, columns: 2, count: 3 },
    maxWidth: 10,
    maxHeight: 10,
    extrude: 0
  });
  const { data, info } = await sharp(sheet.bytes).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [10, 10]);
  const redAt = (x, y) => data[(y * info.width + x) * 4];
  assert.deepEqual([redAt(2, 2), redAt(7, 2), redAt(2, 7), redAt(7, 7)], [100, 150, 200, 0]);
});
