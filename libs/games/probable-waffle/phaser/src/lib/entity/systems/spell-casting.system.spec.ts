import type Phaser from "phaser";
import type { SpellData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-data";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { spellDefinitions } from "../components/combat/spell-definitions";
import { EffectsAnims } from "../../animations/effects";
import * as sceneHelpers from "../../world/services/scene-component-helpers";
import { SpellCastingSystem } from "./spell-casting.system";

type TestSystem = {
  gameObject: Phaser.GameObjects.GameObject;
  audioService: { playSpatialAudioSprite: jest.Mock };
  navigationService: { getTileWorldCenter: jest.Mock };
  spellComponent: { startCooldown: jest.Mock };
  canCastSpell: jest.Mock;
  isInRange: jest.Mock;
  applySpellEffects: jest.Mock;
  onProjectileImpact: (spell: SpellData, tile: { x: number; y: number }, world: { x: number; y: number }) => void;
  castSpell: SpellCastingSystem["castSpell"];
};

describe("spell impact feedback", () => {
  const tile = { x: 2, y: 3, z: 0 };
  const world = { x: 140, y: 220 };
  let system: TestSystem;
  let visible: boolean;
  let sprite: { setDepth: jest.Mock; setTint: jest.Mock };
  let source: { destroy: jest.Mock };

  beforeEach(() => {
    visible = true;
    sprite = { setDepth: jest.fn(), setTint: jest.fn() };
    source = { destroy: jest.fn() };
    const scene = {
      anims: { exists: () => true },
      add: { zone: jest.fn(() => source) },
      cache: { audio: { exists: () => true }, json: { get: () => ({ spritemap: { clip: {} } }) } }
    };
    system = Object.assign(Object.create(SpellCastingSystem.prototype), {
      gameObject: { scene, visible: true },
      audioService: { playSpatialAudioSprite: jest.fn() },
      navigationService: { getTileWorldCenter: jest.fn(() => world) },
      spellComponent: { startCooldown: jest.fn() },
      canCastSpell: jest.fn(() => true),
      isInRange: jest.fn(() => true),
      applySpellEffects: jest.fn(() => true)
    });
    jest.spyOn(sceneHelpers, "getSceneComponent").mockImplementation(
      () =>
        ({
          getTileVisibility: () => (visible ? "visible" : "explored")
        }) as never
    );
    jest
      .spyOn(EffectsAnims, "createAndPlayEffectAnimation")
      .mockReturnValue(sprite as unknown as Phaser.GameObjects.Sprite);
  });

  afterEach(() => jest.restoreAllMocks());

  it("plays visible projectile feedback once at the resolved location", () => {
    const spell: SpellData = {
      ...spellDefinitions[SpellType.Snowstorm],
      projectile: {
        ...spellDefinitions[SpellType.Snowstorm].projectile!,
        impactAnimation: { anims: ["impact_5"], tint: 42 }
      },
      sounds: { impact: { key: "loaded", spriteName: "clip" } }
    };
    system.onProjectileImpact(spell, tile, world);
    expect(EffectsAnims.createAndPlayEffectAnimation).toHaveBeenCalledWith(
      system.gameObject.scene,
      "impact_5",
      140,
      220
    );
    expect(sprite.setDepth).toHaveBeenCalledWith(221);
    expect(sprite.setTint).toHaveBeenCalledWith(42);
    expect(system.audioService.playSpatialAudioSprite).toHaveBeenCalledTimes(1);
    expect(source.destroy).toHaveBeenCalledTimes(1);
    expect(system.applySpellEffects).toHaveBeenCalledTimes(1);
  });

  it("suppresses fogged or absent feedback without suppressing impact", () => {
    visible = false;
    system.onProjectileImpact(
      { ...spellDefinitions[SpellType.Snowstorm], sounds: { impact: { key: "loaded", spriteName: "clip" } } },
      tile,
      world
    );
    visible = true;
    system.onProjectileImpact(spellDefinitions[SpellType.Snowstorm], tile, world);
    expect(EffectsAnims.createAndPlayEffectAnimation).not.toHaveBeenCalled();
    expect(system.audioService.playSpatialAudioSprite).not.toHaveBeenCalled();
    expect(system.applySpellEffects).toHaveBeenCalledTimes(2);
  });

  it("does not play projectile feedback when the impact is rejected", () => {
    system.applySpellEffects.mockReturnValue(false);
    system.onProjectileImpact(
      { ...spellDefinitions[SpellType.Snowstorm], sounds: { impact: { key: "loaded", spriteName: "clip" } } },
      tile,
      world
    );
    expect(system.audioService.playSpatialAudioSprite).not.toHaveBeenCalled();
  });

  it("plays instant impact feedback once and gates cast audio by caster visibility", () => {
    const previous = spellDefinitions[SpellType.HealingLight];
    spellDefinitions[SpellType.HealingLight] = {
      ...previous,
      sounds: { cast: { key: "loaded", spriteName: "clip" }, impact: { key: "loaded", spriteName: "clip" } }
    };
    try {
      system.castSpell(SpellType.HealingLight, tile);
      expect(system.audioService.playSpatialAudioSprite).toHaveBeenCalledTimes(2);
      expect(system.applySpellEffects).toHaveBeenCalledTimes(1);
      (system.gameObject as unknown as { visible: boolean }).visible = false;
      system.castSpell(SpellType.HealingLight, tile);
      expect(system.audioService.playSpatialAudioSprite).toHaveBeenCalledTimes(3);
    } finally {
      spellDefinitions[SpellType.HealingLight] = previous;
    }
  });
});
