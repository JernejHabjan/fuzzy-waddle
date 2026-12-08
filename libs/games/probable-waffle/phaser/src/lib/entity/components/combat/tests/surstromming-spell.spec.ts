import fs from "node:fs";
import path from "node:path";
import Phaser from "phaser";
import { DamageType, ObjectNames, SpellTargetType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { spellDefinitions } from "../spell-definitions";
import { PhaserProjectileFactory } from "../../../../combat/phaser-projectile-factory";
import StinkFish from "../../../../prefabs/weapons/StinkFish";
import { pwActorDefinitions } from "../../../../prefabs/definitions/actor-definitions";

describe("Surströmming spell and Skaduwee unit wiring", () => {
  it("defines Surströmming as a no-research, ground AOE stun + poison spell with stink fish visuals", () => {
    const spell = spellDefinitions[SpellType.Surstromming];

    expect(spell).toBeDefined();
    expect(spell.name).toBe("Surströmming");
    expect(spell.requiresResearch).toBeUndefined();
    expect(spell.autocastDefault).toBe(false);
    expect(spell.targetType).toBe(SpellTargetType.Ground);
    expect(spell.aoeRadius).toBeGreaterThan(0);
    expect(spell.targetEnemies).toBe(true);
    expect(spell.targetAllies).toBe(false);
    expect(spell.targetSelf).toBe(false);
    expect(spell.damageType).toBe(DamageType.Poison);
    expect(spell.instantDamage).toBeGreaterThan(0);
    expect(spell.dotDamage).toBeGreaterThan(0);
    expect(spell.dotDuration).toBeGreaterThan(0);
    expect(spell.stunDuration).toBeGreaterThan(0);
    expect(spell.projectile?.type).toBe(ProjectileType.StinkFishProjectile);
    expect(spell.icon).toEqual({
      key: "factions",
      frame: "weapons/sturmstrunfung/sturmstrunfung.png"
    });
  });

  it("packs the sturmstrunfung frame in the factions atlas", () => {
    const atlasPath = path.resolve(
      __dirname,
      "../../../../../../assets/probable-waffle/atlas/factions.json"
    );
    const atlas = JSON.parse(fs.readFileSync(atlasPath, "utf8")) as {
      textures: Array<{ frames: Array<{ filename: string }> }>;
    };
    const frameNames = atlas.textures.flatMap((texture) => texture.frames.map((frame) => frame.filename));

    expect(frameNames).toContain("weapons/sturmstrunfung/sturmstrunfung.png");
  });

  it("constructs the StinkFish projectile prefab via PhaserProjectileFactory", () => {
    const mockScene = {
      sys: {
        textures: {
          get: jest.fn(() => ({
            get: jest.fn(() => ({ cutWidth: 16, cutHeight: 16, width: 16, height: 16 }))
          }))
        },
        queueDepthSort: jest.fn()
      }
    } as unknown as Phaser.Scene;

    const projectile = PhaserProjectileFactory.create(mockScene, ProjectileType.StinkFishProjectile);
    expect(projectile).toBeInstanceOf(StinkFish);
  });

  it("grants Surströmming and spellCasting to Skaduwee warrior male, magician, bowman, and workers", () => {
    const expectedCasters: ObjectNames[] = [
      ObjectNames.SkaduweeWarriorMale,
      ObjectNames.SkaduweeMagicianFemale,
      ObjectNames.SkaduweeRangedFemale,
      ObjectNames.SkaduweeWorker,
      ObjectNames.SkaduweeWorkerMale,
      ObjectNames.SkaduweeWorkerFemale
    ];

    for (const actorName of expectedCasters) {
      const def = pwActorDefinitions[actorName];
      expect(def.components?.spell?.availableSpells).toContain(SpellType.Surstromming);
      expect(def.systems?.spellCasting?.enabled).toBe(true);
    }

    expect(pwActorDefinitions[ObjectNames.SkaduweeMagicianFemale].components?.spell?.availableSpells).toEqual(
      expect.arrayContaining([
        SpellType.Surstromming,
        SpellType.Snowstorm,
        SpellType.HealingTotem,
        SpellType.HealingLight
      ])
    );
    expect(pwActorDefinitions[ObjectNames.SkaduweeOwl].components?.spell).toBeUndefined();
  });
});
