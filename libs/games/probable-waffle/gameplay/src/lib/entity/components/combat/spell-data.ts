import type { SpellTargeting } from "./spell-targeting";
import { SpellType } from "./spell-type";
import { DamageType, type ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProjectileData } from "./projectile-data";
import { AnimationType } from "../animation/animation-type";
import type { SoundDefinition } from "../actor-audio/sound-definition";

/**
 * Optional cosmetic feedback for a spell. Roles remain absent until a real
 * audio-sprite asset is registered; simulation must never depend on them.
 */
export interface SpellFeedbackSounds {
  /** Sound played at the caster when casting starts. */
  cast?: SoundDefinition;
  /** Sound played at the target zone while a delayed telegraph warning is active. */
  warning?: SoundDefinition;
  /** Sound played at the resolved impact position. */
  impact?: SoundDefinition;
  /** Sound owned by a persistent spell zone, if any. */
  loop?: SoundDefinition;
}

export interface SpellData {
  type: SpellType;
  name: string;
  description: string;
  cooldown: number; // ms between casts. Must be non-zero positive integer
  targeting: SpellTargeting;
  /** How long a ground-targeted scan reveals enemy traps to the casting team. */
  revealTrapsForMs?: number;

  // Damage effects
  damageType?: DamageType;
  instantDamage?: number; // one-time damage on impact
  dotDamage?: number; // damage per tick
  dotTickInterval?: number; // ms between damage ticks
  dotDuration?: number; // total DoT duration

  // Healing effects
  instantHeal?: number; // one-time heal on impact
  hotHeal?: number; // heal per tick (Heal over Time)
  hotTickInterval?: number; // ms between heal ticks
  hotDuration?: number; // total HoT duration

  // Status effects
  stunDuration?: number; // stun duration (0 = no stun)
  slowDuration?: number; // slow duration
  slowAmount?: number; // 0.5 = 50% slower
  tintColor?: number; // visual tint for affected actors

  // Persistent AOE zone (spell creates a lasting area effect)
  persistentZone?: {
    duration: number; // how long zone lasts (ms)
    tickInterval: number; // how often zone applies effects
    visualEffect?: string; // zone visual animation
  };

  // Spawn prefab (summon totem, turret, etc.)
  spawnPrefab?: {
    prefabName: ObjectNames; // which prefab to spawn
    duration?: number; // how long it lasts (undefined = permanent until killed)
    inheritOwner: boolean; // spawned unit belongs to caster's player
  };

  // Delayed telegraphed impact (ground warning before eruption/strike)
  delayedImpact?: {
    delayMs: number; // simulation time between cast and impact
    warningColor?: number; // warning ring color shown to all players with vision
  };

  // Visual & Audio
  projectile?: ProjectileData;
  impactAnimation?: string;
  castAnimation?: AnimationType | string;
  /** Optional registered audio-sprite feedback. */
  sounds?: SpellFeedbackSounds;
  icon: { key: string; frame: string };

  // Research & Autocast
  autocastDefault?: boolean; // default autocast state (default: true)
  requiresResearch?: ResearchType; // Research required to unlock this spell
}
