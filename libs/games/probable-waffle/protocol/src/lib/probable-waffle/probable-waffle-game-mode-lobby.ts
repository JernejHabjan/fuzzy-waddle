import { ResourceType } from "./resource-type-definition";
import { ObjectNames } from "../game-instance/probable-waffle/object-names";

export type StartingResourcesPreset = "low" | "standard" | "high" | "deathmatch";
export type GatherRateMultiplier = 0.75 | 1 | 1.5 | 2;
export type MatchDayNightMode = "default" | "always-day" | "always-night";
export type EliminationRule = "buildings" | "all-actors";

export const MATCH_TIME_LIMIT_OPTIONS: readonly (number | undefined)[] = [undefined, 15, 30, 45, 60, 90];
export const MATCH_UNIT_CAP_OPTIONS: readonly (number | undefined)[] = [50, 75, 100, 150, 200, undefined];
export const GATHER_RATE_OPTIONS: readonly GatherRateMultiplier[] = [0.75, 1, 1.5, 2];

export const STARTING_RESOURCES_MULTIPLIERS: Readonly<Record<StartingResourcesPreset, number>> = {
  low: 0.5,
  standard: 1,
  high: 2,
  deathmatch: 5
};

export interface TieConditions {
  maximumTimeLimitInMinutes?: number;
}

export interface WinConditions {
  noEnemyPlayersLeft?: boolean;
  timeReachedInMinutes?: number;
  kills?: number;
  resources?: Map<ResourceType, number>;
  actorsTotal?: number;
  actorsOfType?: Map<ObjectNames, number>; // e.g. "Soldier": 10 or "Barracks": 1
}

export interface LoseConditions {
  allActorsMustBeEliminated?: boolean;
  allBuildingsMustBeEliminated?: boolean;
}

export interface MapTuning {
  unitCap?: number;
}

/**
 * Legacy container retained for backwards compatibility with saved game modes.
 * Per-slot AI difficulty replaces global AI resource handicap checkboxes.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DifficultyModifiers {}

export function resolveTimeLimitMinutes(minutes: number | undefined | null): number | undefined {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) return undefined;
  return Math.round(minutes);
}

export function resolveUnitCap(unitCap: number | undefined | null): number | undefined {
  if (typeof unitCap !== "number" || !Number.isFinite(unitCap) || unitCap <= 0) return undefined;
  return Math.round(unitCap);
}

export function getEffectiveMaxHousing(rawMaxHousing: number, unitCap: number | undefined | null): number {
  const safeRaw = Math.max(0, Math.floor(Number.isFinite(rawMaxHousing) ? rawMaxHousing : 0));
  const resolvedCap = resolveUnitCap(unitCap);
  return resolvedCap === undefined ? safeRaw : Math.min(safeRaw, resolvedCap);
}

export function resolveStartingResourcesPreset(
  preset: StartingResourcesPreset | undefined | null
): StartingResourcesPreset {
  if (preset === "low" || preset === "high" || preset === "deathmatch") return preset;
  return "standard";
}

export function resolveGatherRateMultiplier(multiplier: number | undefined | null): GatherRateMultiplier {
  if (multiplier === 0.75 || multiplier === 1.5 || multiplier === 2) return multiplier;
  return 1;
}

export function scaleGatherAmount(amount: number, multiplier: number | undefined | null): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const resolved = resolveGatherRateMultiplier(multiplier);
  if (resolved === 1) return amount;
  return Math.max(1, Math.round(amount * resolved));
}

export function resolveMatchDayNightMode(mode: MatchDayNightMode | undefined | null): MatchDayNightMode {
  if (mode === "always-day" || mode === "always-night") return mode;
  return "default";
}

export function resolveEliminationRule(loseConditions: LoseConditions | undefined | null): EliminationRule {
  return loseConditions?.allActorsMustBeEliminated ? "all-actors" : "buildings";
}

export function createLoseConditionsForEliminationRule(rule: EliminationRule): LoseConditions {
  return rule === "all-actors"
    ? { allActorsMustBeEliminated: true, allBuildingsMustBeEliminated: false }
    : { allActorsMustBeEliminated: false, allBuildingsMustBeEliminated: true };
}
