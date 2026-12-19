import { AudioSprites } from "./audio-sprites";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";

// This file was generated from "convert-to-enums.js" script
export enum SharedActorActionsSfx {
  ARROW_HIT = "hit",
  ARROW_SHOOT_1 = "shoot 1",
  ARROW_SHOOT_2 = "shoot 2",
  AXE_HIT = "axe hit",
  BODY_FALL = "body fall",
  BUILDING_DESTROY = "building destroy",
  HAMMERING = "hammering",
  SAWING = "sawing",
  SELECTION = "selection",
  CHOPPING_1 = "chopping 1",
  CHOPPING_2 = "chopping 2",
  CHOPPING_3 = "chopping 3",
  CHOPPING_4 = "chopping 4",
  FIRE_SPELL = "fire spell",
  FIREBALL_HIT = "fireball hit",
  FIREBALL_SHOOT = "fireball shoot",
  FROST_BOLT_FIRE = "frost bolt fire",
  FROST_BOLT_IMPACT = "frost bolt impact",
  HEAL = "heal",
  HEAVY_WEAPON_SWING_1 = "swing 1",
  HEAVY_WEAPON_SWING_2 = "swing 2",
  HEAVY_WEAPON_SWING_3 = "swing 3",
  LEATHER_NOCK = "leather nock",
  MACE_HIT = "mace hit",
  MINING = "mining",
  GRASS_1 = "grass 1",
  GRASS_2 = "grass 2",
  GRASS_3 = "grass 3",
  GRASS_4 = "grass 4",
  GRAVEL_1 = "gravel 1",
  GRAVEL_2 = "gravel 2",
  GRAVEL_3 = "gravel 3",
  GRAVEL_4 = "gravel 4",
  SAND_1 = "sand 1",
  SAND_2 = "sand 2",
  SAND_3 = "sand 3",
  SAND_4 = "sand 4",
  SNOW_1 = "snow 1",
  SNOW_2 = "snow 2",
  SNOW_3 = "snow 3",
  SNOW_4 = "snow 4",
  STONE_1 = "stone 1",
  STONE_2 = "stone 2",
  STONE_3 = "stone 3",
  RALLY_POINT = "rally point",
  SLINGSHOT_FIRE = "slingshot fire",
  SLINGSHOT_HIT = "slingshot hit",
  ARROW_SHOOT_MULTIPLE_1 = "arrows-shoot-multiple-1",
  SPEAR_STAB_HIT_1 = "spear-stab",
  STAFF_HIT_1 = "staff-hit-1",
  PUNCH_HIT_1 = "punch-hit-1",
  PUNCH_HIT_2 = "punch-hit-2",
  SLIME_HIT_1 = "slime-hit-1",
  SLIME_HIT_2 = "slime-hit-2",
  // TODO(#951) Replace synthesized placeholder spell SFX
  SURSTROMMING_SPLAT = "surstromming-splat",
  MEDUSA_GAZE = "medusa-gaze",
  BANSHEE_SCREAM = "banshee-scream",
  BANSHEE_TELEPORT = "banshee-teleport",
  WENDIGO_BRANCHES = "wendigo-branches",
  WENDIGO_STOMP = "wendigo-stomp",
  DIG_TUNNEL = "dig-tunnel",
  SAND_WORM_RUMBLE = "sand-worm-rumble",
  SAND_WORM_BITE = "sand-worm-bite",
  // TODO(#951) Replace synthesized placeholder Alchemist vase SFX
  VASE_THROW = "vase-throw",
  VASE_BREAK = "vase-break"
}

export const SharedActorActionsSfxArrowShootSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.ARROW_SHOOT_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.ARROW_SHOOT_2 }
];

export const SharedActorActionsSfxArrowShootMultipleSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.ARROW_SHOOT_MULTIPLE_1 }
];
export const SharedActorActionsSfxSpearStabHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SPEAR_STAB_HIT_1 }
];
export const SharedActorActionsSfxStaffHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.STAFF_HIT_1 }
];

export const SharedActorActionsSfxPunchHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.PUNCH_HIT_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.PUNCH_HIT_2 }
];

export const SharedActorActionsFurballHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SLIME_HIT_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SLIME_HIT_2 }
];

export const SharedActorActionsSfxChoppingSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.CHOPPING_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.CHOPPING_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.CHOPPING_3 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.CHOPPING_4 }
];

export const SharedActorActionsSfxFireballFireSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.FIREBALL_SHOOT }
];
export const SharedActorActionsSfxFireSpellSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.FIRE_SPELL }
];
export const SharedActorActionsSfxFireballHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.FIREBALL_HIT }
];

export const SharedActorActionsSfxFrostFireSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.FROST_BOLT_FIRE }
];

export const SharedActorActionsSfxFrostImpactSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.FROST_BOLT_IMPACT }
];

export const SharedActorActionsSfxHeavyWeaponSwingSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.HEAVY_WEAPON_SWING_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.HEAVY_WEAPON_SWING_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.HEAVY_WEAPON_SWING_3 }
];

export const SharedActorActionsSfxGrassSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRASS_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRASS_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRASS_3 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRASS_4 }
];

export const SharedActorActionsSfxGravelSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRAVEL_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRAVEL_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRAVEL_3 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.GRAVEL_4 }
];

export const SharedActorActionsSfxSandSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAND_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAND_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAND_3 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAND_4 }
];

export const SharedActorActionsSfxSnowSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SNOW_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SNOW_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SNOW_3 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SNOW_4 }
];

export const SharedActorActionsSfxStoneSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.STONE_1 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.STONE_2 },
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.STONE_3 }
];

export const SharedActorActionsSfxSlingshotFireSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SLINGSHOT_FIRE }
];

export const SharedActorActionsSfxSlingshotHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SLINGSHOT_HIT }
];

export const SharedActorActionsRallyPointSound: SoundDefinition = {
  key: AudioSprites.SHARED_ACTOR_ACTIONS,
  spriteName: SharedActorActionsSfx.RALLY_POINT
};

export const SharedActorActionsSfxSelectionSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SELECTION }
];

export const SharedActorActionsSfxArrowHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.ARROW_HIT }
];

export const SharedActorActionsSfxAxeHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.AXE_HIT }
];

export const SharedActorActionsSfxBodyFallSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.BODY_FALL }
];

export const SharedActorActionsSfxBuildingDestroySounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.BUILDING_DESTROY }
];

export const SharedActorActionsSfxHammeringSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.HAMMERING }
];

export const SharedActorActionsSfxSawingSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAWING }
];

export const SharedActorActionsSfxHealSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.HEAL }
];

export const SharedActorActionsSfxMaceHitSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.MACE_HIT }
];

export const SharedActorActionsSfxMiningSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.MINING }
];

export const SharedActorActionsSfxLeatherNockSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.LEATHER_NOCK }
];

// TODO(#951) Replace synthesized placeholder spell SFX
export const SharedActorActionsSfxSurstrommingSplatSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SURSTROMMING_SPLAT }
];

export const SharedActorActionsSfxMedusaGazeSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.MEDUSA_GAZE }
];

export const SharedActorActionsSfxBansheeScreamSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.BANSHEE_SCREAM }
];

export const SharedActorActionsSfxBansheeTeleportSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.BANSHEE_TELEPORT }
];

export const SharedActorActionsSfxWendigoBranchesSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.WENDIGO_BRANCHES }
];

export const SharedActorActionsSfxWendigoStompSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.WENDIGO_STOMP }
];

export const SharedActorActionsSfxDigTunnelSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.DIG_TUNNEL }
];

export const SharedActorActionsSfxSandWormRumbleSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAND_WORM_RUMBLE }
];

export const SharedActorActionsSfxSandWormBiteSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.SAND_WORM_BITE }
];
// TODO(#951) Replace synthesized placeholder Alchemist vase SFX
export const SharedActorActionsSfxVaseThrowSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.VASE_THROW }
];

export const SharedActorActionsSfxVaseBreakSounds: SoundDefinition[] = [
  { key: AudioSprites.SHARED_ACTOR_ACTIONS, spriteName: SharedActorActionsSfx.VASE_BREAK }
];
