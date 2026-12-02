import { environment } from "@fuzzy-waddle/environments/environment";
import type { AiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type Phaser from "phaser";
import { hasOnlyKeys, isRecord } from "../harness/fixtures/ai-runtime-fixture-values";
import { readAiRuntimeSceneConfig } from "./ai-runtime-scene-config";

/** Fixture-local timing overrides scoped strictly to the active test Phaser game. */
export interface AiRuntimeTimingOverrides {
  readonly decisionIntervalTicks?: number;
  readonly compositionReconsiderationTicks?: number;
  readonly constructionTimeMs?: number;
  readonly trainingTimeMs?: number;
  readonly productionTimeByActorMs?: Readonly<Partial<Record<string, number>>>;
  readonly researchTimeMs?: number;
  readonly researchTimeByTypeMs?: Readonly<Partial<Record<string, number>>>;
  readonly tileMoveDurationMs?: number;
  readonly tileMoveDurationByActorMs?: Readonly<Partial<Record<string, number>>>;
  readonly gatherCooldownMs?: number;
  readonly gatherCooldownByResourceMs?: Readonly<Partial<Record<ResourceType, number>>>;
  readonly cropGrowthDurationMs?: number;
}

const TIMING_KEYS = [
  "decisionIntervalTicks",
  "compositionReconsiderationTicks",
  "constructionTimeMs",
  "trainingTimeMs",
  "productionTimeByActorMs",
  "researchTimeMs",
  "researchTimeByTypeMs",
  "tileMoveDurationMs",
  "tileMoveDurationByActorMs",
  "gatherCooldownMs",
  "gatherCooldownByResourceMs",
  "cropGrowthDurationMs"
] as const;

const RESOURCE_KEYS = Object.values(ResourceType);

function validPositiveInt(value: unknown, max: number): boolean {
  return (
    value === undefined || (typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= max)
  );
}

function validDurationMap(value: unknown, allowedKeys?: readonly string[]): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  if (allowedKeys && !hasOnlyKeys(value, allowedKeys)) return false;
  const entries = Object.entries(value);
  if (entries.length > 64) return false;
  return entries.every(
    ([key, ms]) =>
      key.length > 0 &&
      key.length <= 80 &&
      typeof ms === "number" &&
      Number.isSafeInteger(ms) &&
      ms >= 1 &&
      ms <= 300_000
  );
}

export function validAiRuntimeTimingOverrides(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value) || !hasOnlyKeys(value, TIMING_KEYS)) return false;
  return (
    validPositiveInt(value["decisionIntervalTicks"], 200) &&
    validPositiveInt(value["compositionReconsiderationTicks"], 400) &&
    validPositiveInt(value["constructionTimeMs"], 300_000) &&
    validPositiveInt(value["trainingTimeMs"], 300_000) &&
    validDurationMap(value["productionTimeByActorMs"]) &&
    validPositiveInt(value["researchTimeMs"], 300_000) &&
    validDurationMap(value["researchTimeByTypeMs"]) &&
    validPositiveInt(value["tileMoveDurationMs"], 10_000) &&
    validDurationMap(value["tileMoveDurationByActorMs"]) &&
    validPositiveInt(value["gatherCooldownMs"], 10_000) &&
    validDurationMap(value["gatherCooldownByResourceMs"], RESOURCE_KEYS) &&
    validPositiveInt(value["cropGrowthDurationMs"], 300_000)
  );
}

export function readAiRuntimeTimingOverrides(
  game: Phaser.Game | null | undefined
): AiRuntimeTimingOverrides | undefined {
  if (environment.production || !game) return undefined;
  return readAiRuntimeSceneConfig(game)?.timing;
}

export function applyAiRuntimeProfileTiming(
  game: Phaser.Game | null | undefined,
  profile: AiProfileConfig
): AiProfileConfig {
  const timing = readAiRuntimeTimingOverrides(game);
  if (!timing) return profile;
  const decisionIntervalTicks = timing.decisionIntervalTicks ?? profile.decisionIntervalTicks;
  const compositionReconsiderationTicks =
    timing.compositionReconsiderationTicks ?? profile.compositionReconsiderationTicks;
  if (
    decisionIntervalTicks === profile.decisionIntervalTicks &&
    compositionReconsiderationTicks === profile.compositionReconsiderationTicks
  ) {
    return profile;
  }
  return { ...profile, decisionIntervalTicks, compositionReconsiderationTicks };
}

export function resolveAiRuntimeConstructionTimeMs(
  game: Phaser.Game | null | undefined,
  actorName: string,
  baseMs: number
): number {
  if (baseMs <= 0) return baseMs;
  const timing = readAiRuntimeTimingOverrides(game);
  return timing?.productionTimeByActorMs?.[actorName] ?? timing?.constructionTimeMs ?? baseMs;
}

export function resolveAiRuntimeTrainingTimeMs(
  game: Phaser.Game | null | undefined,
  actorName: string,
  baseMs: number
): number {
  if (baseMs <= 0) return baseMs;
  const timing = readAiRuntimeTimingOverrides(game);
  return timing?.productionTimeByActorMs?.[actorName] ?? timing?.trainingTimeMs ?? baseMs;
}

export function resolveAiRuntimeResearchTimeMs(
  game: Phaser.Game | null | undefined,
  researchType: string,
  baseMs: number
): number {
  if (baseMs <= 0) return baseMs;
  const timing = readAiRuntimeTimingOverrides(game);
  return timing?.researchTimeByTypeMs?.[researchType] ?? timing?.researchTimeMs ?? baseMs;
}

export function resolveAiRuntimeTileMoveDurationMs(
  game: Phaser.Game | null | undefined,
  actorName: string,
  baseMs: number
): number {
  if (baseMs <= 0) return baseMs;
  const timing = readAiRuntimeTimingOverrides(game);
  return timing?.tileMoveDurationByActorMs?.[actorName] ?? timing?.tileMoveDurationMs ?? baseMs;
}

export function resolveAiRuntimeGatherCooldownMs(
  game: Phaser.Game | null | undefined,
  resourceType: ResourceType,
  baseMs: number
): number {
  if (baseMs <= 0) return baseMs;
  const timing = readAiRuntimeTimingOverrides(game);
  return timing?.gatherCooldownByResourceMs?.[resourceType] ?? timing?.gatherCooldownMs ?? baseMs;
}

export function resolveAiRuntimeCropGrowthDurationMs(game: Phaser.Game | null | undefined, baseMs: number): number {
  if (baseMs <= 0) return baseMs;
  const timing = readAiRuntimeTimingOverrides(game);
  return timing?.cropGrowthDurationMs ?? baseMs;
}
