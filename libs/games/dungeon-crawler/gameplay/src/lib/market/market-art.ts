import { type Scene } from "phaser";
import { AnimationsFaune, AssetsDungeon } from "../assets";
import { marketArtAnimations } from "./market-art-animations";
import { vaultTilesPath, vaultTilesTexture } from "./market-vault-layout";
import { marketTileSize } from "./market-world-types";

const artDirectory = "assets/dungeon-crawler/market";
const legacyDirectory = "assets/dungeon-crawler";
export const marketTexture = "market-art";

/** Native-scale atlas frames, with terrain at 16 px and props aligned to their bottom edge. */
export const marketArt = {
  grass: "grass",
  path: "path",
  floor: "floor",
  wall: "wall",
  indoors: "indoors",
  carpet: "carpet",
  cellarWall: "cellarWall",
  grassDetail: "grassDetail",
  well: "well",
  stallBakery: "stallBakery",
  stallProduce: "stallProduce",
  stallBooks: "stallBooks",
  stallTea: "stallTea",
  stallParcels: "stallParcels",
  stallFlowers: "stallFlowers",
  house: "house",
  house2: "house2",
  entrance: "entrance",
  entrance2: "entrance2",
  tree: "tree",
  pine: "pine",
  bush: "bush",
  flower: "flower",
  mushroom: "mushroom",
  sign: "sign",
  stump: "stump",
  gate: "gate",
  stall: "stallBakery",
  barrel: "barrel",
  statue: "statue",
  bed: "bed",
  table: "table",
  desk: "desk",
  bookcase: "bookcase",
  chair: "chair",
  vase: "vase",
  stair: "stair",
  flour: "flour",
  banner: "banner",
  picnic: "picnic",
  bread: "bread",
  apple: "apple",
  tea: "tea",
  book: "book",
  receipt: "receipt",
  parcel: "parcel",
  charm: "charm",
  map: "map",
  heart: "heart",
  arrow: "arrow",
  player: "player-idle-down-0",
  skeleton: "skeleton-idle-down-0",
  slime: "slime-idle-down-0",
  bat: "bat-idle-down-0",
  bea: "bea-idle-down-0",
  visitor: "visitor-idle-down-0",
  visitor2: "visitor2-idle-down-0",
  visitor3: "visitor3-idle-down-0",
  goblin: "goblin-idle-down-0",
  mimic: "mimic-idle-down-0",
  archer: "archer-idle-down-0",
  ogre: "ogre-idle-down-0",
  wizard: "wizard-idle-down-0",
  torch: "torch-0",
  door: "door-0",
  trap: "trap-0",
  chest: "chest-0",
  scout: AnimationsFaune.default,
  vaultChest: "chest_empty_open_anim_f0.png",
  vaultChestOpen: "chest_empty_open_anim_f2.png",
  fireWall: "fireWall-3",
  fireCircle: "fireCircle-0"
} as const;

export type MarketArtKey = keyof typeof marketArt;

const legacyPropTextures: Partial<Record<MarketArtKey, AssetsDungeon>> = {
  scout: AssetsDungeon.faune,
  vaultChest: AssetsDungeon.treasure,
  vaultChestOpen: AssetsDungeon.treasure
};

export function marketPropTexture(art: MarketArtKey): string {
  return legacyPropTextures[art] ?? marketTexture;
}

export const marketLizardIdle = "market-lizard-idle";
export const marketLizardRun = "market-lizard-run";

/** Horizontal origin is centered. Feet and shadows sit above padding reserved for attack poses. */
export const marketActorOriginY = {
  player: 0.85,
  skeleton: 0.85,
  slime: 0.95833333,
  bat: 0.875,
  bea: 1,
  visitor: 1,
  visitor2: 1,
  visitor3: 1,
  goblin: 1,
  mimic: 1,
  archer: 0.66666667,
  ogre: 0.66666667,
  wizard: 0.90625
} as const;

export type MarketActorKey = keyof typeof marketActorOriginY;
export type MarketArtDirection = "down" | "left" | "right" | "up";
export type MarketArtAction = "idle" | "walk" | "attack";

const actionsByActor: Record<MarketActorKey, readonly MarketArtAction[]> = {
  player: ["idle", "walk", "attack"],
  skeleton: ["idle", "walk", "attack"],
  slime: ["idle", "walk", "attack"],
  bat: ["idle", "walk", "attack"],
  bea: ["idle"],
  visitor: ["idle"],
  visitor2: ["idle"],
  visitor3: ["idle"],
  goblin: ["idle", "walk"],
  mimic: ["idle", "walk", "attack"],
  archer: ["idle", "walk", "attack"],
  ogre: ["idle", "walk", "attack"],
  wizard: ["idle", "walk", "attack"]
};

export const marketEffectAnimation = {
  torch: "market-torch",
  door: "market-door",
  trap: "market-trap",
  chest: "market-chest",
  fireWall: "market-fireWall",
  fireCircle: "market-fireCircle"
} as const;

export function preloadMarketArt(scene: Scene): void {
  scene.load.atlas(marketTexture, `${artDirectory}/market.png`, `${artDirectory}/market.json`);
  scene.load.multiatlas(AssetsDungeon.faune, `${legacyDirectory}/character/fauna.json`, `${legacyDirectory}/character`);
  scene.load.atlas(
    AssetsDungeon.lizard,
    `${legacyDirectory}/enemies/lizard.png`,
    `${legacyDirectory}/enemies/lizard.json`
  );
  scene.load.atlas(
    AssetsDungeon.treasure,
    `${legacyDirectory}/items/treasure.png`,
    `${legacyDirectory}/items/treasure.json`
  );
  scene.load.image(AssetsDungeon.knife, `${legacyDirectory}/weapons/weapon_knife.png`);
  scene.load.spritesheet(vaultTilesTexture, vaultTilesPath, {
    frameWidth: marketTileSize,
    frameHeight: marketTileSize
  });
}

/** The animation manager belongs to the game and survives scene restarts. */
export function createMarketAnimations(scene: Scene): void {
  for (const [key, action] of [
    [marketLizardIdle, "idle"],
    [marketLizardRun, "run"]
  ] as const) {
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frameRate: 12,
      repeat: -1,
      frames: [0, 1, 2, 3].map((index) => ({
        key: AssetsDungeon.lizard,
        frame: `lizard_m_${action}_anim_f${index}.png`
      }))
    });
  }
  for (const [key, frame] of [
    [AnimationsFaune.idleDown, "walk-down-3.png"],
    [AnimationsFaune.idleUp, "walk-up-3.png"],
    [AnimationsFaune.idleSide, "walk-side-3.png"]
  ] as const) {
    if (scene.anims.exists(key)) continue;
    scene.anims.create({ key, frames: [{ key: AssetsDungeon.faune, frame }] });
  }
  for (const [key, prefix] of [
    [AnimationsFaune.runDown, "run-down"],
    [AnimationsFaune.runUp, "run-up"],
    [AnimationsFaune.runSide, "run-side"]
  ] as const) {
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frameRate: 15,
      repeat: -1,
      frames: Array.from({ length: 8 }, (_, index) => ({
        key: AssetsDungeon.faune,
        frame: `${prefix}-${index + 1}.png`
      }))
    });
  }
  if (!scene.anims.exists(AnimationsFaune.faint)) {
    scene.anims.create({
      key: AnimationsFaune.faint,
      frameRate: 12,
      repeat: 0,
      frames: [1, 2, 3, 4].map((index) => ({
        key: AssetsDungeon.faune,
        frame: `faint-${index}.png`
      }))
    });
  }
  for (const [stem, [frameRate, loop, sequence]] of Object.entries(marketArtAnimations)) {
    const key = `market-${stem}`;
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frameRate,
      repeat: loop ? -1 : 0,
      frames: sequence.map((index) => ({ key: marketTexture, frame: `${stem}-${index}` }))
    });
  }
}

/** Stationary villagers keep their directional idle when asked to move or attack. */
export function marketAnimation(
  actor: MarketActorKey,
  action: MarketArtAction,
  direction: MarketArtDirection = "down"
): string {
  const available = actionsByActor[actor].includes(action) ? action : "idle";
  return `market-${actor}-${available}-${direction}`;
}
