import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { alphaBounds } from "./pack-sprites.mjs";

const phaserSource = "libs/games/probable-waffle/phaser/src";
const portraitDirectory = "metadata/probable-waffle/sprites/factions";
const rankFamilies = [
  ["tivara", "maceman_male", "idle"],
  ["tivara", "slingshot_female", "long_range_idle"],
  ["skaduwee", "warrior_male", "idle"],
  ["skaduwee", "ranged_female", "long_range_idle"],
  ["skaduwee", "magician_female", "idle"]
];
const extraSpritesheets = {
  "general/warrior": "warrior_idle",
  "skaduwee/worker_female": "base_idle",
  "skaduwee/worker_male": "base_idle_1",
  "tivara/worker_female": "base_idle_2",
  "tivara/worker_male": "base_idle_3"
};
const mobSpritesheets = {
  cyclops: "cyclops_idle",
  minotaur: "minotaur_idle",
  mummy: "mummy_idle",
  orc_boomerang: "orc_boomerang_idle",
  orc_magician: "orc_magician_idle",
  orc_warrior: "orc_warrior_idle",
  pirate_scimitar: "pirate_scimitar_idle",
  pirate_swordsman: "pirate_swordsman_idle",
  skeleton_bowman: "skeleton_bowman_idle",
  skeleton_melee: "skeleton_idle",
  skeleton_scythe: "skeleton_scythe_idle",
  skeleton_swordsman: "skeleton_swordsman_idle",
  zombie1: "zombie1_idle",
  zombie2: "zombie2_idle",
  zombie3: "zombie3_idle"
};

export const factionsAtlasProject = `${phaserSource}/metadata/probable-waffle/texture-packer/factions.tps`;
const southIdleFrame = 4;
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };

function portraitSpecs() {
  const ranks = rankFamilies.flatMap(([faction, name, pose]) =>
    [1, 2, 3].map((level) => ({
      name: `character_icons/${faction}/${name}${level === 1 ? "" : `_lvl${level}`}.png`,
      sheetKey: `${name}_lvl${level}_${pose}`,
      crop: false
    }))
  );
  const extras = Object.entries(extraSpritesheets).map(([name, sheetKey]) => ({
    name: `character_icons/${name}.png`,
    sheetKey,
    crop: false
  }));
  const mobs = Object.entries(mobSpritesheets).map(([name, sheetKey]) => ({
    name: `character_icons/mobs/${name}.png`,
    sheetKey,
    crop: true
  }));
  return [...ranks, ...extras, ...mobs];
}

/** Keeps generated atlas names connected to the same spritesheet registrations as Phaser. */
export function characterPortraitSources(root) {
  const source = join(root, phaserSource);
  const pack = JSON.parse(
    readFileSync(join(source, "assets/probable-waffle/asset-packers/asset-pack-probable-waffle.json"), "utf8")
  );
  const sheets = new Map(
    Object.values(pack)
      .flatMap((section) => section.files ?? [])
      .filter(({ type }) => type === "spritesheet")
      .map((sheet) => [sheet.key, sheet])
  );
  return portraitSpecs().map((spec) => {
    const sheet = sheets.get(spec.sheetKey);
    if (!sheet) throw new Error(`Missing portrait spritesheet: ${spec.sheetKey}`);
    const { frameWidth, frameHeight, margin, spacing } = sheet.frameConfig;
    if (margin || spacing) throw new Error(`Portrait spritesheet must use a regular grid: ${spec.sheetKey}`);
    return {
      ...spec,
      frame: southIdleFrame,
      frameWidth,
      frameHeight,
      path: join(source, sheet.url),
      file: join(source, portraitDirectory, spec.name)
    };
  });
}

export async function buildCharacterPortraits(root) {
  const portraits = [];
  for (const spec of characterPortraitSources(root)) {
    const image = sharp(spec.path).ensureAlpha();
    const { width } = await image.metadata();
    const columns = Math.floor(width / spec.frameWidth);
    const frame = image.extract({
      left: (spec.frame % columns) * spec.frameWidth,
      top: Math.floor(spec.frame / columns) * spec.frameHeight,
      width: spec.frameWidth,
      height: spec.frameHeight
    });
    let bytes;
    if (spec.crop) {
      // Tight bounds keep a 32 px mob icon readable even if the source frame is 192 px.
      const { data, info } = await frame.raw().toBuffer({ resolveWithObject: true });
      const { x, y, w, h } = alphaBounds(data, info.width, info.height, 1, 0);
      bytes = await sharp(data, { raw: info })
        .extract({ left: x, top: y, width: w, height: h })
        .resize(60, 60, { kernel: sharp.kernel.nearest, fit: "contain", background: transparent })
        .extend({ top: 2, bottom: 2, left: 2, right: 2, background: transparent })
        .png()
        .toBuffer();
    } else {
      bytes = await frame.png().toBuffer();
    }
    portraits.push({ name: spec.name, file: spec.file, bytes });
  }
  return portraits;
}
