import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import type { SpellData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-data";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import { DamageType, ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { BansheeAnimationTypes } from "../../../prefabs/characters/mobs/banshee/anims-banshee";
import { MedusaAnimationTypes } from "../../../prefabs/characters/mobs/medusa/anims-medusa";
import { WendigoAnimationTypes } from "../../../prefabs/characters/mobs/forest_wendigo/anims-forest_wendigo";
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

const frostCastSound = SharedActorActionsSfxFrostFireSounds[0]!;
const frostImpactSound = SharedActorActionsSfxFrostImpactSounds[0]!;
const fireCastSound = SharedActorActionsSfxFireSpellSounds[0]!;
const healSound = SharedActorActionsSfxHealSounds[0]!;
// TODO(#951) Replace synthesized placeholder spell SFX
const surstrommingSplatSound = SharedActorActionsSfxSurstrommingSplatSounds[0]!;
const medusaGazeSound = SharedActorActionsSfxMedusaGazeSounds[0]!;
const bansheeScreamSound = SharedActorActionsSfxBansheeScreamSounds[0]!;
const bansheeTeleportSound = SharedActorActionsSfxBansheeTeleportSounds[0]!;
const wendigoBranchesSound = SharedActorActionsSfxWendigoBranchesSounds[0]!;
const wendigoStompSound = SharedActorActionsSfxWendigoStompSounds[0]!;
const digTunnelSound = SharedActorActionsSfxDigTunnelSounds[0]!;
const sandWormRumbleSound = SharedActorActionsSfxSandWormRumbleSounds[0]!;
const sandWormBiteSound = SharedActorActionsSfxSandWormBiteSounds[0]!;

export const spellDefinitions: Record<SpellType, SpellData> = {
  // ========== SNOWSTORM - AOE Freeze + DoT ==========
  [SpellType.Snowstorm]: {
    type: SpellType.Snowstorm,
    name: "Snowstorm",
    description: "Freezes enemies in an area, dealing frost damage over time",
    cooldown: 30000,
    targeting: { mode: "circle", range: 8, radius: 3, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Frost,
    instantDamage: 5,
    dotDamage: 2,
    dotTickInterval: 1000,
    dotDuration: 5000,
    stunDuration: 5000,
    tintColor: 0x6666ff,
    projectile: {
      type: ProjectileType.SnowstormProjectile,
      speed: 400,
      orientation: { randomizeOrientation: false, pointingOrientation: 270 },
      impactAnimation: { anims: [EffectsAnims.ANIM_IMPACT_23], tint: 0x99ccff },
      spawnBehavior: {
        type: "fall",
        spawnOffsetY: -200, // Spawn 200 pixels above target
        ease: "Cubic.easeIn" // Accelerate as it falls
      }
    },
    castAnimation: AnimationType.Cast,
    sounds: { cast: frostCastSound, impact: frostImpactSound },
    icon: { key: "factions", frame: "spell_icons/snowstorm.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true,
    requiresResearch: ResearchType.SnowstormSpell
  },

  // ========== FIRESTORM - Persistent AOE Burn Zone ==========
  [SpellType.Firestorm]: {
    type: SpellType.Firestorm,
    name: "Firestorm",
    description: "Creates a burning zone that damages enemies who enter or remain inside",
    cooldown: 45000,
    targeting: { mode: "circle", range: 10, radius: 4, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Fire,
    tintColor: 0xff6600,
    persistentZone: {
      duration: 8000,
      tickInterval: 1000,
      visualEffect: "fire_zone_effect"
    },
    dotDamage: 5,
    dotTickInterval: 1000,
    dotDuration: 2000,
    castAnimation: AnimationType.Cast,
    sounds: { cast: fireCastSound },
    icon: { key: "factions", frame: "spell_icons/firestorm.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: false,
    requiresResearch: ResearchType.FirestormSpell
  },

  // ========== SAND WORM - Telegraphed Colossal Ground-Shake Eruption ==========
  [SpellType.SandWorm]: {
    type: SpellType.SandWorm,
    name: "Sand Worm",
    description:
      "Shakes the ground beneath the target area as a warning, then summons a colossal sand worm that bursts out and devours all ground enemies inside",
    cooldown: 55000,
    targeting: {
      mode: "circle",
      range: 10,
      radius: 3,
      filter: { allies: false, enemies: true, self: false, domains: ["land"] }
    },
    damageType: DamageType.Physical,
    instantDamage: 120,
    stunDuration: 1500,
    tintColor: 0xd9a05b,
    delayedImpact: {
      delayMs: 2000,
      warningColor: 0xe69530
    },
    castAnimation: AnimationType.Cast,
    sounds: { warning: sandWormRumbleSound, impact: sandWormBiteSound },
    icon: { key: "factions", frame: "spell_icons/sand_worm.png" }, // TODO(#951) Replace placeholder icon
    autocastDefault: false,
    requiresResearch: ResearchType.SandWormSpell
  },

  // ========== FROST NOVA - AOE Slow (no stun) ==========
  [SpellType.FrostNova]: {
    type: SpellType.FrostNova,
    name: "Frost Nova",
    description: "Slows all enemies in an area by 50% for 4 seconds",
    cooldown: 20000,
    targeting: { mode: "circle", range: 6, radius: 3, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Frost,
    instantDamage: 3,
    slowDuration: 4000,
    slowAmount: 0.5,
    tintColor: 0x99ccff,
    projectile: {
      type: ProjectileType.FrostBoltProjectile,
      speed: 500,
      orientation: { randomizeOrientation: false, pointingOrientation: 270 },
      impactAnimation: { anims: [EffectsAnims.ANIM_IMPACT_23], tint: 0x99ccff }
    },
    castAnimation: AnimationType.Cast,
    sounds: { cast: frostCastSound, impact: frostImpactSound },
    icon: { key: "factions", frame: "spell_icons/frost_nova.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true,
    requiresResearch: ResearchType.FrostNovaSpell
  },

  // ========== SURSTRÖMMING - AOE Stink Fish Stun + Poison ==========
  [SpellType.Surstromming]: {
    type: SpellType.Surstromming,
    name: "Surströmming",
    description: "Hurls a notoriously foul fermented fish, stunning enemies and poisoning them in a small area",
    cooldown: 30000,
    targeting: { mode: "circle", range: 6, radius: 2, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Poison,
    instantDamage: 6,
    dotDamage: 2,
    dotTickInterval: 1000,
    dotDuration: 4000,
    stunDuration: 3000,
    tintColor: 0x66cc33,
    projectile: {
      type: ProjectileType.StinkFishProjectile,
      speed: 380,
      orientation: {
        randomizeOrientation: true,
        pointingOrientation: 270,
        rotationSpeed: 300
      },
      impactAnimation: { anims: [EffectsAnims.ANIM_IMPACT_10], tint: 0x66cc33 }
    },
    castAnimation: AnimationType.Cast,
    sounds: { impact: surstrommingSplatSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "factions", frame: "weapons/sturmstrunfung/sturmstrunfung.png" },
    autocastDefault: false
  },

  // ========== HEALING LIGHT - Single Target Instant Heal ==========
  [SpellType.HealingLight]: {
    type: SpellType.HealingLight,
    name: "Healing Light",
    description: "Instantly restores 30 health to a friendly unit",
    cooldown: 15000,
    targeting: { mode: "unit", range: 6, filter: { allies: true, enemies: false, self: true } },
    instantHeal: 30,
    tintColor: 0x00ff88,
    castAnimation: AnimationType.Cast,
    sounds: { cast: healSound, impact: healSound },
    icon: { key: "factions", frame: "spell_icons/healing_light.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true,
    requiresResearch: ResearchType.HealingLightSpell
  },

  // ========== HEALING RAIN - AOE Heal Over Time Zone ==========
  [SpellType.HealingRain]: {
    type: SpellType.HealingRain,
    name: "Healing Rain",
    description: "Creates a healing zone that restores health to allies inside",
    cooldown: 60000,
    targeting: { mode: "circle", range: 8, radius: 4, filter: { allies: true, enemies: false, self: true } },
    tintColor: 0x00ff88,
    persistentZone: {
      duration: 10000,
      tickInterval: 1000,
      visualEffect: "healing_rain_effect"
    },
    hotHeal: 5,
    hotTickInterval: 1000,
    hotDuration: 0,
    castAnimation: AnimationType.Cast,
    sounds: { cast: healSound },
    icon: { key: "factions", frame: "spell_icons/healing_rain.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: false,
    requiresResearch: ResearchType.HealingRainSpell
  },

  // ========== HEALING TOTEM - Spawn Prefab ==========
  [SpellType.HealingTotem]: {
    type: SpellType.HealingTotem,
    name: "Healing Totem",
    description: "Summons a totem that heals nearby allies for 20 seconds",
    cooldown: 90000,
    targeting: { mode: "point", range: 5 },
    tintColor: 0x00ff88,
    spawnPrefab: {
      prefabName: ObjectNames.HealingTotem,
      duration: 20000,
      inheritOwner: true
    },
    castAnimation: AnimationType.Cast,
    sounds: { cast: healSound },
    icon: { key: "factions", frame: "spell_icons/healing_totem.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: false,
    requiresResearch: ResearchType.HealingTotemSpell
  },

  // ========== FLY SWARM - Summon Attacking Fly Cloud ==========
  [SpellType.FlySwarm]: {
    type: SpellType.FlySwarm,
    name: "Fly Swarm",
    description: "Summons a buzzing cloud of flies that chases and attacks nearby enemies for 15 seconds",
    cooldown: 25000,
    targeting: { mode: "circle", range: 7, radius: 1, filter: { allies: false, enemies: true, self: false } },
    tintColor: 0x5c7a33,
    spawnPrefab: {
      prefabName: ObjectNames.FlySwarm,
      duration: 15000,
      inheritOwner: true
    },
    castAnimation: AnimationType.Cast,
    sounds: { cast: fireCastSound },
    icon: { key: "factions", frame: "spell_icons/firestorm.png" }, // TODO(#951) Replace placeholder fly swarm icon
    autocastDefault: true
  },

  // ========== MEDUSA GAZE - Cone Petrify Stun ==========
  [SpellType.MedusaGaze]: {
    type: SpellType.MedusaGaze,
    name: "Gaze",
    description: "Turns enemies in a cone to stone, stunning them for a long duration.",
    cooldown: 30000,
    targeting: { mode: "cone", length: 5, angleDegrees: 60, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Physical, // todo?
    instantDamage: 2,
    stunDuration: 30000,
    tintColor: 0x8877ff,
    castAnimation: MedusaAnimationTypes.GazeAttack,
    sounds: { cast: medusaGazeSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "factions", frame: "spell_icons/medusa_gaze.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true
  },

  // ========== BANSHEE SCREAM - Cone Stun ==========
  [SpellType.BansheeScream]: {
    type: SpellType.BansheeScream,
    name: "Scream",
    description: "Unleashes a piercing scream in a cone, stunning enemies in front of the banshee.",
    cooldown: 30000,
    targeting: { mode: "cone", length: 5, angleDegrees: 70, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Physical, // todo?
    instantDamage: 2,
    stunDuration: 5000,
    tintColor: 0x7799ff,
    castAnimation: BansheeAnimationTypes.Scream,
    sounds: { cast: bansheeScreamSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "factions", frame: "spell_icons/banshee_scream.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true
  },
  // ========== BANSHEE TELEPORT ==========
  [SpellType.BansheeTeleport]: {
    type: SpellType.BansheeTeleport,
    name: "Phase Shift",
    description: "The banshee instantly slips through the spirit realm, reappearing at a nearby target location.",
    cooldown: 30000,
    targeting: { mode: "teleport", range: 8, arrivalAnimation: BansheeAnimationTypes.Appear },
    castAnimation: BansheeAnimationTypes.Disappear,
    sounds: { cast: bansheeTeleportSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "factions", frame: "spell_icons/banshee_teleport.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: false,
    requiresResearch: ResearchType.BansheeTeleport
  },
  // ========== WENDIGO BRANCHES ==========
  [SpellType.WendigoBranches]: {
    type: SpellType.WendigoBranches,
    name: "Living Branches",
    description: "Living branches erupt from the ground in a straight line, damaging all enemies in their path.",
    cooldown: 20000,
    targeting: {
      mode: "line",
      length: 6,
      width: 1,
      filter: { allies: false, enemies: true, self: false, domains: ["land", "water"] }
    },
    damageType: DamageType.Physical,
    instantDamage: 20,
    castAnimation: WendigoAnimationTypes.CastBranch,
    sounds: { cast: wendigoBranchesSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "factions", frame: "spell_icons/wendigo_branches.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true,
    requiresResearch: ResearchType.WendigoBranches
  },
  // ========== WENDIGO STOMP ==========
  [SpellType.WendigoStomp]: {
    type: SpellType.WendigoStomp,
    name: "Stomp",
    description: "Stomps the ground, stunning enemies around the wendigo.",
    cooldown: 30000,
    targeting: { mode: "self", radius: 3, filter: { allies: false, enemies: true, self: false } },
    damageType: DamageType.Physical, // todo?
    instantDamage: 2,
    stunDuration: 5000,
    tintColor: 0xc29966,
    castAnimation: WendigoAnimationTypes.Stomp,
    sounds: { cast: wendigoStompSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "factions", frame: "spell_icons/wendigo_stomp.png" }, // TODO(#951) Replace AI-generated placeholder icon
    autocastDefault: true
  },

  // ========== DIG TUNNEL - Tunneling Badger ==========
  [SpellType.DigTunnel]: {
    type: SpellType.DigTunnel,
    name: "Dig Tunnel",
    description:
      "Digs an underground tunnel from the badger's current tile to a target land tile, creating two linked holes.",
    cooldown: 1000,
    targeting: { mode: "point", range: 120 },
    tintColor: 0xd99b43,
    castAnimation: "burrow",
    sounds: { cast: digTunnelSound }, // TODO(#951) Replace synthesized placeholder SFX
    icon: { key: "animals_2", frame: "badger/burrow/se/19.png" },
    autocastDefault: false
  }
};
