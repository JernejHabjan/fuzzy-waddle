import * as fs from "fs";
import * as path from "path";
import { researchDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-definitions";
import { spellDefinitions } from "../entity/components/combat/spell-definitions";
import { weaponDefinitions } from "../entity/components/combat/weapon-definitions";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { EffectsAnims } from "../animations/effects";
import { bansheeDefinition } from "../prefabs/characters/mobs/banshee/banshee.definition";
import { corpyDefinition } from "../prefabs/characters/mobs/corpy/corpy.definition";
import { earthGolemDefinition } from "../prefabs/characters/mobs/earth_golem/earth_golem.definition";
import { flowerMonsterDefinition } from "../prefabs/characters/mobs/flower_monster/flower_monster.definition";
import { forestWendigoDefinition } from "../prefabs/characters/mobs/forest_wendigo/forest_wendigo.definition";
import { medusaDefinition } from "../prefabs/characters/mobs/medusa/medusa.definition";
import { metalGolemDefinition } from "../prefabs/characters/mobs/metal_golem/metal_golem.definition";
import { sandWormDefinition } from "../prefabs/characters/mobs/sand_worm/sand_worm.definition";
import { snowWendigoDefinition } from "../prefabs/characters/mobs/snow_wendigo/snow_wendigo.definition";
import { stoneGolemDefinition } from "../prefabs/characters/mobs/stone_golem/stone_golem.definition";
import { orc1Definition } from "../prefabs/characters/mobs/orc1/orc1.definition";
import { orc2Definition } from "../prefabs/characters/mobs/orc2/orc2.definition";
import { orc3Definition } from "../prefabs/characters/mobs/orc3/orc3.definition";
import { plant1Definition } from "../prefabs/characters/mobs/plant1/plant1.definition";
import { plant2Definition } from "../prefabs/characters/mobs/plant2/plant2.definition";
import { plant3Definition } from "../prefabs/characters/mobs/plant3/plant3.definition";
import { vampires1Definition } from "../prefabs/characters/mobs/vampires1/vampires1.definition";
import { vampires2Definition } from "../prefabs/characters/mobs/vampires2/vampires2.definition";
import { vampires3Definition } from "../prefabs/characters/mobs/vampires3/vampires3.definition";
import { healingTotemDefinition } from "../prefabs/buildings/tivara/HealingTotem/healing-totem.definition";
import { pwActorDefinitions } from "../prefabs/definitions/actor-definitions";
import { actorPrefabs } from "./actor-prefabs";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";

interface AssetPackEntry {
  type?: string;
  key?: string;
  url?: string;
  jsonURL?: string;
}

const phaserSrcRoot = path.resolve(__dirname, "../..");

function loadAssetPackEntries(): AssetPackEntry[] {
  const packFiles = [
    path.join(phaserSrcRoot, "assets/probable-waffle/asset-packers/asset-pack-probable-waffle.json"),
    path.join(phaserSrcRoot, "assets/probable-waffle/asset-packers/asset-pack-probable-waffle-gui.json"),
    path.join(phaserSrcRoot, "assets/probable-waffle/asset-packers/asset-pack-tivara-magician-male.json")
  ];

  const entries: AssetPackEntry[] = [];
  for (const packFile of packFiles) {
    const raw = JSON.parse(fs.readFileSync(packFile, "utf8")) as Record<string, { files?: AssetPackEntry[] }>;
    for (const section of Object.values(raw)) {
      if (Array.isArray(section?.files)) {
        entries.push(...section.files);
      }
    }
  }
  return entries;
}

function loadAtlasFrames(): Map<string, Set<string>> {
  const framesByKey = new Map<string, Set<string>>();
  for (const entry of loadAssetPackEntries()) {
    if ((entry.type === "multiatlas" || entry.type === "atlas") && entry.key && entry.url) {
      const fullPath = path.join(phaserSrcRoot, entry.url);
      const atlas = JSON.parse(fs.readFileSync(fullPath, "utf8")) as {
        textures?: Array<{ frames?: Array<{ filename?: string }> }>;
        frames?: Record<string, unknown> | Array<{ filename?: string }>;
      };
      const frameNames = new Set<string>();
      for (const texture of atlas.textures ?? []) {
        for (const frame of texture.frames ?? []) {
          if (frame.filename) {
            frameNames.add(frame.filename);
          }
        }
      }
      if (Array.isArray(atlas.frames)) {
        for (const frame of atlas.frames) {
          if (frame.filename) {
            frameNames.add(frame.filename);
          }
        }
      } else if (atlas.frames && typeof atlas.frames === "object") {
        for (const frameName of Object.keys(atlas.frames)) {
          frameNames.add(frameName);
        }
      }
      framesByKey.set(entry.key, frameNames);
    }
  }
  return framesByKey;
}

function loadAudioSprites(): Map<string, Set<string>> {
  const spritesByKey = new Map<string, Set<string>>();
  for (const entry of loadAssetPackEntries()) {
    if (entry.type === "audioSprite" && entry.key && entry.jsonURL) {
      const fullPath = path.join(phaserSrcRoot, entry.jsonURL);
      const audioSprite = JSON.parse(fs.readFileSync(fullPath, "utf8")) as {
        spritemap?: Record<string, unknown>;
      };
      spritesByKey.set(entry.key, new Set(Object.keys(audioSprite.spritemap ?? {})));
    }
  }
  return spritesByKey;
}

function loadEffectAnimationKeys(): Set<string> {
  const animPath = path.join(phaserSrcRoot, "assets/probable-waffle/animations/effects.json");
  const parsed = JSON.parse(fs.readFileSync(animPath, "utf8")) as { anims?: Array<{ key?: string }> };
  return new Set((parsed.anims ?? []).map((anim) => anim.key).filter((key): key is string => Boolean(key)));
}

describe("Probable Waffle asset metadata references (#778)", () => {
  const atlasFrames = loadAtlasFrames();
  const audioSprites = loadAudioSprites();
  const effectAnims = loadEffectAnimationKeys();

  it("resolves every spell icon frame and spell audio sprite in committed assets", () => {
    for (const [spellType, spell] of Object.entries(spellDefinitions)) {
      if (spell.icon) {
        const frames = atlasFrames.get(spell.icon.key);
        expect(frames).toBeDefined();
        expect(frames?.has(spell.icon.frame)).toBe(true);
      }

      for (const sound of [spell.sounds?.cast, spell.sounds?.impact]) {
        if (!sound) continue;
        const sprites = audioSprites.get(sound.key);
        expect(sprites).toBeDefined();
        expect(sprites?.has(sound.spriteName)).toBe(true);
      }

      expect(spell.type).toBe(spellType);
    }
  });

  it("resolves every research icon frame in committed atlases", () => {
    for (const research of Object.values(researchDefinitions)) {
      if (!research.icon) continue;
      const frames = atlasFrames.get(research.icon.key);
      expect(frames).toBeDefined();
      expect(frames?.has(research.icon.frame)).toBe(true);
    }
  });

  it("resolves mob and HealingTotem smallImage frames in committed atlases", () => {
    const definitions = [
      bansheeDefinition,
      corpyDefinition,
      earthGolemDefinition,
      flowerMonsterDefinition,
      forestWendigoDefinition,
      medusaDefinition,
      metalGolemDefinition,
      sandWormDefinition,
      snowWendigoDefinition,
      stoneGolemDefinition,
      orc1Definition,
      orc2Definition,
      orc3Definition,
      plant1Definition,
      plant2Definition,
      plant3Definition,
      vampires1Definition,
      vampires2Definition,
      vampires3Definition,
      healingTotemDefinition
    ];

    for (const def of definitions) {
      const smallImage = def.components.info.smallImage;
      expect(smallImage).toBeDefined();
      const frames = atlasFrames.get(smallImage.key);
      expect(frames).toBeDefined();
      expect(frames?.has(smallImage.frame)).toBe(true);
    }
  });

  it("includes depleted wood, stone, and mineral frames in the outside atlas", () => {
    const outsideFrames = atlasFrames.get("outside");
    expect(outsideFrames).toBeDefined();
    expect(outsideFrames?.has("foliage/tree_trunks/tree_fallen.png")).toBe(true);
    expect(outsideFrames?.has("nature/resources/stone_pile_depleted_1.png")).toBe(true);
    expect(outsideFrames?.has("nature/resources/minerals_pile_depleted_1.png")).toBe(true);
  });

  it("registers all status-effect animations in anims/effects.json", () => {
    for (const animKey of [EffectsAnims.ANIM_IMPACT_5, EffectsAnims.ANIM_IMPACT_10, EffectsAnims.ANIM_IMPACT_23]) {
      expect(effectAnims.has(animKey)).toBe(true);
    }
  });

  it("resolves every configured actor audio sprite and marker across all prefabs (#337)", () => {
    const emptyAudioActors: string[] = [];
    const unresolvedRefs: string[] = [];

    for (const [actorName, def] of Object.entries(pwActorDefinitions)) {
      const sounds = def.components?.audio?.sounds;
      if (!sounds) continue;

      const entries = Object.entries(sounds);
      if (entries.length === 0) {
        emptyAudioActors.push(actorName);
        continue;
      }

      for (const [soundType, defs] of entries) {
        if (!Array.isArray(defs)) {
          unresolvedRefs.push(`${actorName}.${soundType} -> non-array (${typeof defs})`);
          continue;
        }
        for (const sound of defs) {
          const sprites = audioSprites.get(sound.key);
          if (!sprites || !sprites.has(sound.spriteName)) {
            unresolvedRefs.push(`${actorName}.${soundType} -> ${sound.key}:${sound.spriteName}`);
          }
        }
      }
    }

    expect(emptyAudioActors).toEqual([]);
    expect(unresolvedRefs).toEqual([]);
  });

  it("configures selection SFX for all selectable buildings, siege engines, boats, and mobs (#337)", () => {
    const excludedNonInteractive = new Set([
      "TivaraWorker",
      "SkaduweeWorker",
      "TunnelTransitGroup",
      "OrchardTree",
      "CropsBeans",
      "CropsCabbage",
      "CropsCucumbers",
      "CropsGrapes",
      "CropsLettuce",
      "CropsPeppers",
      "CropsPineapple",
      "CropsPumpkin",
      "CropsSunflowers",
      "CropsWheat",
      "CropsZucchini",
      "GroundBoletus",
      "GroundCarrot",
      "GroundChampignons",
      "GroundTurnip"
    ]);
    const missingSelect: string[] = [];

    for (const [actorName, def] of Object.entries(pwActorDefinitions)) {
      if (!def.components?.selectable || excludedNonInteractive.has(actorName)) continue;
      const selectSounds = def.components?.audio?.sounds?.[SoundType.Select];
      if (!selectSounds || selectSounds.length === 0) {
        missingSelect.push(actorName);
      }
    }

    expect(missingSelect).toEqual([]);
  });

  it("maps every ObjectNames entry in both pwActorDefinitions and actorPrefabs (#985)", () => {
    const names = Object.values(ObjectNames);
    const missingDefinitions = names.filter((name) => !pwActorDefinitions[name]);
    const missingPrefabs = names.filter((name) => !actorPrefabs[name]);

    expect(missingDefinitions).toEqual([]);
    expect(missingPrefabs).toEqual([]);
  });

  it("resolves monster ranged weapon impact animations and SFX sprites in committed assets (#779)", () => {
    const rangedWeapons = [
      weaponDefinitions[WeaponType.FlowerSpit],
      weaponDefinitions[WeaponType.SandWormShootAcid],
      weaponDefinitions[WeaponType.CorpyAcid]
    ];
    for (const weapon of rangedWeapons) {
      for (const animKey of weapon.projectile.impactAnimation.anims) {
        expect(effectAnims.has(animKey)).toBe(true);
      }
      for (const soundGroup of [weapon.sounds.preparing, weapon.sounds.fire, weapon.sounds.hit]) {
        for (const sound of soundGroup ?? []) {
          const sprites = audioSprites.get(sound.key);
          expect(sprites).toBeDefined();
          expect(sprites?.has(sound.spriteName)).toBe(true);
        }
      }
    }
  });

  it("resolves HealingTotem pulsating animation frames in the factions atlas (#1041)", () => {
    const skaduweeBuildingsAnims = JSON.parse(
      fs.readFileSync(path.join(phaserSrcRoot, "assets/probable-waffle/animations/skaduwee/buildings.json"), "utf8")
    ) as { anims: Array<{ key: string; frames: Array<{ key: string; frame: string }> }> };
    const anim = skaduweeBuildingsAnims.anims.find(
      (entry) => entry.key === "buildings/skaduwee/healing_totem/healing_totem"
    );
    expect(anim).toBeDefined();
    expect(anim?.frames.length).toBeGreaterThanOrEqual(4);
    for (const frame of anim?.frames ?? []) {
      expect(frame.key).toBe("factions");
      expect(atlasFrames.get("factions")?.has(frame.frame)).toBe(true);
    }
  });
});
