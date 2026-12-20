import { spellDefinitions } from "./spell-definitions";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { EffectsAnims } from "../../../animations/effects";
import {
  SharedActorActionsSfxBansheeScreamSounds,
  SharedActorActionsSfxBansheeTeleportSounds,
  SharedActorActionsSfxDigTunnelSounds,
  SharedActorActionsSfxFireSpellSounds,
  SharedActorActionsSfxFrostFireSounds,
  SharedActorActionsSfxFrostImpactSounds,
  SharedActorActionsSfxHealSounds,
  SharedActorActionsSfxMedusaGazeSounds,
  SharedActorActionsSfxSandWormBiteSounds,
  SharedActorActionsSfxSandWormRumbleSounds,
  SharedActorActionsSfxSurstrommingSplatSounds,
  SharedActorActionsSfxWendigoBranchesSounds,
  SharedActorActionsSfxWendigoStompSounds
} from "../../../sfx/shared-actor-actions-sfx";

describe("spellDefinitions feedback", () => {
  it("plays a frost impact at the end of Snowstorm's vertical fall", () => {
    expect(spellDefinitions[SpellType.Snowstorm].projectile).toMatchObject({
      spawnBehavior: { type: "fall" },
      impactAnimation: { anims: [EffectsAnims.ANIM_IMPACT_23], tint: 0x99ccff }
    });
  });

  it("uses registered, semantically matching audio-sprite definitions for supported spell feedback", () => {
    expect(spellDefinitions[SpellType.Snowstorm].sounds).toEqual({
      cast: SharedActorActionsSfxFrostFireSounds[0],
      impact: SharedActorActionsSfxFrostImpactSounds[0]
    });
    expect(spellDefinitions[SpellType.Firestorm].sounds).toEqual({ cast: SharedActorActionsSfxFireSpellSounds[0] });
    expect(spellDefinitions[SpellType.FrostNova].sounds).toEqual({
      cast: SharedActorActionsSfxFrostFireSounds[0],
      impact: SharedActorActionsSfxFrostImpactSounds[0]
    });
    expect(spellDefinitions[SpellType.HealingLight].sounds).toEqual({
      cast: SharedActorActionsSfxHealSounds[0],
      impact: SharedActorActionsSfxHealSounds[0]
    });
    expect(spellDefinitions[SpellType.HealingRain].sounds).toEqual({ cast: SharedActorActionsSfxHealSounds[0] });
    expect(spellDefinitions[SpellType.HealingTotem].sounds).toEqual({ cast: SharedActorActionsSfxHealSounds[0] });
    expect(spellDefinitions[SpellType.Surstromming].sounds).toEqual({
      impact: SharedActorActionsSfxSurstrommingSplatSounds[0]
    });
    expect(spellDefinitions[SpellType.MedusaGaze].sounds).toEqual({
      cast: SharedActorActionsSfxMedusaGazeSounds[0]
    });
    expect(spellDefinitions[SpellType.BansheeScream].sounds).toEqual({
      cast: SharedActorActionsSfxBansheeScreamSounds[0]
    });
    expect(spellDefinitions[SpellType.BansheeTeleport].sounds).toEqual({
      cast: SharedActorActionsSfxBansheeTeleportSounds[0]
    });
    expect(spellDefinitions[SpellType.WendigoBranches].sounds).toEqual({
      cast: SharedActorActionsSfxWendigoBranchesSounds[0]
    });
    expect(spellDefinitions[SpellType.WendigoStomp].sounds).toEqual({
      cast: SharedActorActionsSfxWendigoStompSounds[0]
    });
    expect(spellDefinitions[SpellType.DigTunnel].sounds).toEqual({
      cast: SharedActorActionsSfxDigTunnelSounds[0]
    });
    expect(spellDefinitions[SpellType.SandWorm].sounds).toEqual({
      warning: SharedActorActionsSfxSandWormRumbleSounds[0],
      impact: SharedActorActionsSfxSandWormBiteSounds[0]
    });
  });

  it("configures SandWorm as a telegraphed land-only AOE at least 5 tiles wide", () => {
    const sandWorm = spellDefinitions[SpellType.SandWorm];
    expect(sandWorm.delayedImpact?.delayMs).toBeGreaterThan(0);
    expect(sandWorm.targeting).toMatchObject({
      mode: "circle",
      filter: { allies: false, enemies: true, self: false, domains: ["land"] }
    });
    if (sandWorm.targeting.mode === "circle") {
      expect(sandWorm.targeting.radius * 2).toBeGreaterThanOrEqual(5);
    }
  });

  it("does not reference the former unregistered projectile impact animations", () => {
    for (const spellDefinition of Object.values(spellDefinitions)) {
      const impactAnimations = spellDefinition.projectile?.impactAnimation?.anims ?? [];
      expect(impactAnimations).not.toContain("snowstorm_impact");
      expect(impactAnimations).not.toContain("frost_nova_impact");
    }
  });
});
