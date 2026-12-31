import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { buildCharacterPortraits, characterPortraitSources } from "./character-portraits.mjs";
import { alphaBounds } from "./pack-sprites.mjs";

const workspace = fileURLToPath(new URL("../../../", import.meta.url));

test("packs distinct mob icons from readable south idle frames while keeping rank atlas names", async () => {
  const sources = characterPortraitSources(workspace);
  const icons = new Map((await buildCharacterPortraits(workspace)).map((sprite) => [sprite.name, sprite.bytes]));
  assert.equal(icons.size, 35);
  assert(!icons.has("character_icons/tivara/worker.png"));
  assert(!icons.has("character_icons/skaduwee/worker.png"));
  assert(!icons.has("character_icons/tivara/alchemist.png"));

  const mob = sources.find((source) => source.name === "character_icons/mobs/mummy.png");
  assert.equal(mob.sheetKey, "mummy_idle");
  assert.equal(mob.frame, 4);
  const mummy = await sharp(icons.get(mob.name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(mummy.info.width, 64);
  assert.equal(mummy.info.height, 64);
  const bounds = alphaBounds(mummy.data, 64, 64, 1, 0);
  assert(Math.max(bounds.w, bounds.h) >= 55);
  assert(!icons.get(mob.name).equals(icons.get("character_icons/mobs/zombie1.png")));

  const rank = sources.find((source) => source.name === "character_icons/tivara/maceman_male_lvl3.png");
  const source = sharp(rank.path).ensureAlpha();
  const columns = Math.floor((await source.metadata()).width / rank.frameWidth);
  const expected = await source
    .extract({
      left: (rank.frame % columns) * rank.frameWidth,
      top: Math.floor(rank.frame / columns) * rank.frameHeight,
      width: rank.frameWidth,
      height: rank.frameHeight
    })
    .raw()
    .toBuffer();
  const actual = await sharp(icons.get(rank.name)).raw().toBuffer();
  assert(actual.equals(expected));
});
