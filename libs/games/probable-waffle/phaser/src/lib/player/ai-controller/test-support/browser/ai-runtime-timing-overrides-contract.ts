import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { hasOnlyKeys, isRecord } from "../harness/fixtures/ai-runtime-fixture-values";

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
