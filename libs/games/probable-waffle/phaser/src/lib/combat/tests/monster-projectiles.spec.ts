import fs from "node:fs";
import path from "node:path";
import Phaser from "phaser";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { PhaserProjectileFactory } from "../phaser-projectile-factory";
import FlowerSpitProjectile from "../../prefabs/weapons/FlowerSpitProjectile";
import SandWormAcidProjectile from "../../prefabs/weapons/SandWormAcidProjectile";
import CorpyAcidProjectile from "../../prefabs/weapons/CorpyAcidProjectile";
import SlingshotRock from "../../prefabs/weapons/SlingshotRock";
import SkaduweeOwlFurball from "../../prefabs/weapons/SkaduweeOwlFurball";
import { weaponDefinitions } from "../../entity/components/combat/weapon-definitions";
import { EffectsAnims } from "../../animations/effects";
import {
  FLOWER_MONSTER_PLANT_SHOT_ANIM,
  FlowerMonsterAnimationTypes
} from "../../prefabs/characters/mobs/flower_monster/anims-flower_monster";
import {
  SAND_WORM_POISON_SHOT_ANIM,
  SandWormAnimationTypes
} from "../../prefabs/characters/mobs/sand_worm/anims-sand_worm";
import { SharedActorActionsSfxSurstrommingSplatSounds } from "../../sfx/shared-actor-actions-sfx";
import { SkaduweeOwlSfxFurballFireSounds } from "../../prefabs/characters/skaduwee/skaduwee-owl/SkaduweeOwlSfx";

function createMockScene(registeredAnims: string[] = []): Phaser.Scene {
  const animSet = new Set(registeredAnims);
  return {
    anims: {
      exists: jest.fn((key: string) => animSet.has(key)),
      on: jest.fn(),
      off: jest.fn(),
      get: jest.fn()
    },
    sys: {
      textures: {
        get: jest.fn(() => ({
          get: jest.fn(() => ({ cutWidth: 16, cutHeight: 16, width: 16, height: 16 }))
        }))
      },
      anims: {
        exists: jest.fn((key: string) => animSet.has(key)),
        on: jest.fn(),
        off: jest.fn(),
        get: jest.fn()
      },
      updateList: {
        add: jest.fn(),
        remove: jest.fn()
      },
      queueDepthSort: jest.fn()
    }
  } as unknown as Phaser.Scene;
}

describe("Monster projectile presentation and weapon wiring (#779)", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("constructs dedicated monster projectiles instead of SlingshotRock or SkaduweeOwlFurball fallbacks", () => {
    const playSpy = jest.spyOn(Phaser.GameObjects.Sprite.prototype, "play").mockImplementation(function (this: Phaser.GameObjects.Sprite) {
      return this;
    });
    const setScaleSpy = jest.spyOn(Phaser.GameObjects.Sprite.prototype, "setScale");
    const scene = createMockScene([FLOWER_MONSTER_PLANT_SHOT_ANIM, SAND_WORM_POISON_SHOT_ANIM]);

    const flowerSpit = PhaserProjectileFactory.create(scene, ProjectileType.FlowerSpit);
    expect(flowerSpit).toBeInstanceOf(FlowerSpitProjectile);
    expect(flowerSpit).not.toBeInstanceOf(SlingshotRock);
    expect(playSpy).toHaveBeenCalledWith({ key: FLOWER_MONSTER_PLANT_SHOT_ANIM, repeat: -1 });

    const sandWormAcid = PhaserProjectileFactory.create(scene, ProjectileType.SandWormAcid);
    expect(sandWormAcid).toBeInstanceOf(SandWormAcidProjectile);
    expect(sandWormAcid).not.toBeInstanceOf(SlingshotRock);
    expect(playSpy).toHaveBeenCalledWith({ key: SAND_WORM_POISON_SHOT_ANIM, repeat: -1 });

    const corpyAcid = PhaserProjectileFactory.create(scene, ProjectileType.CorpyAcidProjectile);
    expect(corpyAcid).toBeInstanceOf(CorpyAcidProjectile);
    expect(corpyAcid).not.toBeInstanceOf(SkaduweeOwlFurball);
    expect(setScaleSpy).toHaveBeenCalledWith(0.75);
  });

  it("configures FlowerSpit, SandWormShootAcid, and CorpyAcid with approved animations, impacts, and SFX", () => {
    const flowerSpit = weaponDefinitions[WeaponType.FlowerSpit];
    expect(flowerSpit.animationType).toBe(FlowerMonsterAnimationTypes.AttackSpit);
    expect(flowerSpit.projectile.spawnHeightRatio).toBe(0.8);
    expect(flowerSpit.projectile.impactAnimation).toEqual({
      anims: [EffectsAnims.ANIM_IMPACT_10],
      tint: 0x66cc33
    });
    expect(flowerSpit.sounds.fire).toBe(SkaduweeOwlSfxFurballFireSounds);
    expect(flowerSpit.sounds.hit).toBe(SharedActorActionsSfxSurstrommingSplatSounds);

    const sandWormAcid = weaponDefinitions[WeaponType.SandWormShootAcid];
    expect(sandWormAcid.animationType).toBe(SandWormAnimationTypes.Shoot);
    expect(sandWormAcid.projectile.spawnHeightRatio).toBe(0.8);
    expect(sandWormAcid.projectile.impactAnimation).toEqual({
      anims: [EffectsAnims.ANIM_IMPACT_10],
      tint: 0x66cc33
    });
    expect(sandWormAcid.sounds.fire).toBe(SkaduweeOwlSfxFurballFireSounds);
    expect(sandWormAcid.sounds.hit).toBe(SharedActorActionsSfxSurstrommingSplatSounds);

    const corpyAcid = weaponDefinitions[WeaponType.CorpyAcid];
    expect(corpyAcid.projectile.impactAnimation).toEqual({
      anims: [EffectsAnims.ANIM_IMPACT_10],
      tint: 0xc8ff32
    });
    expect(corpyAcid.sounds.fire).toBe(SkaduweeOwlSfxFurballFireSounds);
    expect(corpyAcid.sounds.hit).toBe(SharedActorActionsSfxSurstrommingSplatSounds);
  });

  it("references committed mob projectile animations in atlas animation definitions", () => {
    const flowerAnimPath = path.resolve(
      __dirname,
      "../../../assets/probable-waffle/animations/mobs_flower_monster_anim.json"
    );
    const sandWormAnimPath = path.resolve(
      __dirname,
      "../../../assets/probable-waffle/animations/mobs_sand_worm_anim.json"
    );

    const flowerAnims = JSON.parse(fs.readFileSync(flowerAnimPath, "utf8")) as { anims: Array<{ key: string }> };
    const sandWormAnims = JSON.parse(fs.readFileSync(sandWormAnimPath, "utf8")) as { anims: Array<{ key: string }> };

    expect(flowerAnims.anims.map((anim) => anim.key)).toContain(FLOWER_MONSTER_PLANT_SHOT_ANIM);
    expect(sandWormAnims.anims.map((anim) => anim.key)).toContain(SAND_WORM_POISON_SHOT_ANIM);
  });
});
