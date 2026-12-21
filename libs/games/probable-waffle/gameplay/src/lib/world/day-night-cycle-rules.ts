import {
  FactionType,
  ObjectNames,
  type ProbableWaffleDayNightAsymmetryProfile,
  type ProbableWaffleDayNightCycleMode,
  type ProbableWaffleDayNightPhase
} from "@fuzzy-waddle/probable-waffle-protocol";

export const DEFAULT_DAY_NIGHT_CYCLE_DURATION_MS = 60_000 * 5;
export const DAY_NIGHT_SLEEPING_AGGRO_RANGE = 2;
export const DAY_NIGHT_RESTING_SUPPORT_RADIUS_TILES = 6;
export const DAY_NIGHT_NIGHT_VISION_FACTOR = 0.75;
export const DAY_NIGHT_MIN_VISION_RANGE = 2;

const NIGHT_VISION_EXEMPT_ACTORS = new Set<string>([
  ObjectNames.WatchTower,
  ObjectNames.TallStoneTower,
  ObjectNames.TallWoodenTower,
  ObjectNames.SkaduweeOwl
]);

const LIGHT_POOL_TILE_RADII: Readonly<Record<string, number>> = {
  [ObjectNames.Sandhold]: 7,
  [ObjectNames.FrostForge]: 7,
  [ObjectNames.Emberstone]: 7,
  [ObjectNames.Olival]: 4,
  [ObjectNames.WatchTower]: 7,
  [ObjectNames.TallStoneTower]: 7,
  [ObjectNames.TallWoodenTower]: 6,
  [ObjectNames.InfantryInn]: 5,
  [ObjectNames.GoblinFire]: 5
};

const DIURNAL_SLEEP_MOBS = new Set<string>([
  ObjectNames.OrcWarrior,
  ObjectNames.OrcBoomerang,
  ObjectNames.OrcMagician,
  ObjectNames.PirateScimitar,
  ObjectNames.PirateSwordsman,
  ObjectNames.Cyclops,
  ObjectNames.Minotaur,
  ObjectNames.Minotaur2
]);

const DIURNAL_SLEEP_WILDLIFE = new Set<string>([
  ObjectNames.Deer,
  ObjectNames.Stag,
  ObjectNames.Sheep,
  ObjectNames.Sheep2,
  ObjectNames.Rooster,
  ObjectNames.Turkey,
  ObjectNames.Hare,
  ObjectNames.Chick,
  ObjectNames.Lamb,
  ObjectNames.Calf,
  ObjectNames.Bull,
  ObjectNames.Piglet,
  ObjectNames.Boar,
  ObjectNames.Boar2,
  ObjectNames.Black_grouse
]);

const NOCTURNAL_WILDLIFE = new Set<string>([
  ObjectNames.Wolf,
  ObjectNames.Fox,
  ObjectNames.Badger,
  ObjectNames.Hedgehog
]);

const NOCTURNAL_MOBS = new Set<string>([
  ObjectNames.SkeletonBowman,
  ObjectNames.SkeletonMelee,
  ObjectNames.SkeletonScythe,
  ObjectNames.SkeletonSwordsman,
  ObjectNames.Zombie1,
  ObjectNames.Zombie2,
  ObjectNames.Zombie3,
  ObjectNames.Banshee,
  ObjectNames.Mummy,
  ObjectNames.PumpkinWarlock,
  ObjectNames.PumpkinWarlockBat,
  ObjectNames.SnowWendigo,
  ObjectNames.ForestWendigo
]);

const RESTING_SUPPORT_STRUCTURES = new Set<string>([
  ObjectNames.Sandhold,
  ObjectNames.FrostForge,
  ObjectNames.InfantryInn,
  ObjectNames.HealingTotem,
  ObjectNames.Olival,
  ObjectNames.GoblinFire
]);

export type DayNightVisionInput = {
  baseRange: number;
  phase: ProbableWaffleDayNightPhase;
  objectName: string;
  factionType?: FactionType;
  asymmetryProfile: ProbableWaffleDayNightAsymmetryProfile;
  isSleeping: boolean;
  inLightPool: boolean;
};

export type DayNightDamageInput = {
  phase: ProbableWaffleDayNightPhase;
  objectName: string;
  factionType?: FactionType;
  asymmetryProfile: ProbableWaffleDayNightAsymmetryProfile;
};

export type DayNightRestingInput = {
  phase: ProbableWaffleDayNightPhase;
  factionType?: FactionType;
  asymmetryProfile: ProbableWaffleDayNightAsymmetryProfile;
  nearSupportStructure: boolean;
  isIdle: boolean;
};

export type DayNightPhaseSummary = {
  label: string;
  tooltip: string;
};

/** Maps a normalized [0, 1) cycle value (0 = midnight, 0.5 = noon) into a discrete gameplay phase. */
export function resolveDayNightPhase(normalizedTime: number): ProbableWaffleDayNightPhase {
  const wrapped = wrapUnitInterval(normalizedTime);
  if (wrapped < 0.18 || wrapped >= 0.82) return "night";
  if (wrapped < 0.3) return "dawn";
  if (wrapped < 0.7) return "day";
  return "dusk";
}

/** Computes normalized [0, 1) time from elapsed simulation milliseconds and map cycle mode. */
export function resolveNormalizedCycleTime(
  elapsedMs: number,
  durationMs: number,
  startTimeNormalized: number,
  mode: ProbableWaffleDayNightCycleMode
): number {
  if (mode === "always-day") return 0.5;
  if (mode === "always-night") return 0;
  const safeDuration = Math.max(1_000, durationMs || DEFAULT_DAY_NIGHT_CYCLE_DURATION_MS);
  const startOffset = wrapUnitInterval(startTimeNormalized);
  return wrapUnitInterval(startOffset + elapsedMs / safeDuration);
}

export function isNightPhase(phase: ProbableWaffleDayNightPhase): boolean {
  return phase === "night";
}

export function isDayPhase(phase: ProbableWaffleDayNightPhase): boolean {
  return phase === "day";
}

export function isNightVisionExemptActor(objectName: string): boolean {
  return NIGHT_VISION_EXEMPT_ACTORS.has(objectName);
}

export function getLightPoolRadiusTiles(objectName: string): number {
  return LIGHT_POOL_TILE_RADII[objectName] ?? 0;
}

export function isDiurnalSleepMob(objectName: string): boolean {
  return DIURNAL_SLEEP_MOBS.has(objectName);
}

export function isDiurnalSleepWildlife(objectName: string): boolean {
  return DIURNAL_SLEEP_WILDLIFE.has(objectName);
}

export function isNocturnalWildlife(objectName: string): boolean {
  return NOCTURNAL_WILDLIFE.has(objectName);
}

export function isNocturnalMob(objectName: string): boolean {
  return NOCTURNAL_MOBS.has(objectName);
}

export function isRestingSupportStructure(objectName: string): boolean {
  return RESTING_SUPPORT_STRUCTURES.has(objectName);
}

/**
 * Resolves effective tile vision range under day-night rules.
 * Skirmish keeps faction differences minimal; campaign amplifies Tivara (day) and Skaduwee (night) identity.
 */
export function computeEffectiveVisionRange(input: DayNightVisionInput): number {
  const { baseRange, phase, objectName, factionType, asymmetryProfile, isSleeping, inLightPool } = input;
  if (baseRange <= 0) return 0;
  if (isSleeping) {
    return Math.min(baseRange, DAY_NIGHT_SLEEPING_AGGRO_RANGE);
  }

  if (phase === "night") {
    if (isNocturnalMob(objectName)) {
      return baseRange + 2;
    }
    if (isNightVisionExemptActor(objectName) || inLightPool) {
      return baseRange;
    }
    const factor =
      asymmetryProfile === "campaign" && factionType === FactionType.Skaduwee ? 0.9 : DAY_NIGHT_NIGHT_VISION_FACTOR;
    return Math.max(DAY_NIGHT_MIN_VISION_RANGE, Math.round(baseRange * factor));
  }

  if (phase === "day" && asymmetryProfile === "campaign" && factionType === FactionType.Tivara) {
    return baseRange + 1;
  }

  return baseRange;
}

/**
 * Resolves attack damage scaling for nocturnal threats and campaign-mode faction asymmetry.
 * Competitive skirmish returns `1` for both playable factions so time of day does not dictate attack timing.
 */
export function computeDayNightDamageMultiplier(input: DayNightDamageInput): number {
  const { phase, objectName, factionType, asymmetryProfile } = input;
  if (phase === "night" && isNocturnalMob(objectName)) {
    return 1.15;
  }
  if (asymmetryProfile !== "campaign") {
    return 1;
  }
  if (phase === "day" && factionType === FactionType.Tivara) {
    return 1.12;
  }
  if (phase === "night" && factionType === FactionType.Skaduwee) {
    return 1.12;
  }
  return 1;
}

/**
 * Resolves passive HP/s recovery for idle player units resting near friendly base/support buildings.
 */
export function computeRestingHealPerSecond(input: DayNightRestingInput): number {
  if (!input.isIdle || !input.nearSupportStructure) return 0;
  if (input.phase === "night") {
    if (input.asymmetryProfile === "campaign" && input.factionType === FactionType.Skaduwee) {
      return 3;
    }
    return 2;
  }
  if (input.phase === "day" && input.asymmetryProfile === "campaign" && input.factionType === FactionType.Tivara) {
    return 2;
  }
  return 0;
}

/** Returns user-facing HUD label and active-effects summary for the current phase and asymmetry profile. */
export function getDayNightPhaseSummary(
  phase: ProbableWaffleDayNightPhase,
  asymmetryProfile: ProbableWaffleDayNightAsymmetryProfile
): DayNightPhaseSummary {
  switch (phase) {
    case "dawn":
      return {
        label: "Dawn",
        tooltip: "Dawn — Daylight returning; sleeping camps awakening."
      };
    case "day":
      return {
        label: "Day",
        tooltip:
          asymmetryProfile === "campaign"
            ? "Day — Full vision; Tivara units gain daytime vigor."
            : "Day — Full vision; neutral camps and wildlife active."
      };
    case "dusk":
      return {
        label: "Dusk",
        tooltip: "Dusk — Night approaching; prepare scouts and light pools."
      };
    case "night":
      return {
        label: "Night",
        tooltip:
          asymmetryProfile === "campaign"
            ? "Night — Vision -25% outside light pools; neutrals sleep; nocturnal mobs & Skaduwee empowered."
            : "Night — Vision -25% outside light pools (WatchTower/Owl exempt); neutrals sleep; idle units rest near base."
      };
  }
}

function wrapUnitInterval(value: number): number {
  const mod = value % 1;
  return mod < 0 ? mod + 1 : mod;
}
