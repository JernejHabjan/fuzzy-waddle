import { environment } from "@fuzzy-waddle/environments/environment";
import type { AiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type Phaser from "phaser";
import type { AiRuntimeTimingOverrides } from "./ai-runtime-timing-overrides-contract";
import { AI_RUNTIME_BROWSER_TEST_CONFIG_KEY, AI_RUNTIME_BROWSER_TEST_HOST_KEY } from "./ai-runtime-browser-test-keys";
import { validAiRuntimeTimingOverrides } from "./ai-runtime-timing-overrides-contract";

export type { AiRuntimeTimingOverrides } from "./ai-runtime-timing-overrides-contract";
export { validAiRuntimeTimingOverrides } from "./ai-runtime-timing-overrides-contract";

let cachedRaw: string | null = null;
let cachedTiming: AiRuntimeTimingOverrides | undefined;

/**
 * Deliberately a leaf module: engine components import this file, so it must not import the full browser-test
 * config validator (which reaches back into engine components). Only the `timing` field is read and validated here.
 */
function readSessionTiming(): AiRuntimeTimingOverrides | undefined {
  const raw = window.sessionStorage.getItem(AI_RUNTIME_BROWSER_TEST_CONFIG_KEY);
  if (raw === cachedRaw) return cachedTiming;
  cachedRaw = raw;
  cachedTiming = undefined;
  if (!raw) return undefined;
  try {
    const config = JSON.parse(raw) as Record<string, unknown> | null;
    if (
      !config ||
      config["schemaVersion"] !== 1 ||
      config["enabled"] !== true ||
      config["startPaused"] !== true ||
      !Number.isSafeInteger(config["seed"]) ||
      (config["seed"] as number) < 0
    )
      return undefined;
    const timing: unknown = config["timing"];
    if (timing !== undefined && validAiRuntimeTimingOverrides(timing)) {
      cachedTiming = timing as AiRuntimeTimingOverrides;
    }
  } catch {
    cachedTiming = undefined;
  }
  return cachedTiming;
}

export function readAiRuntimeTimingOverrides(
  game: Phaser.Game | null | undefined
): AiRuntimeTimingOverrides | undefined {
  if (environment.production || !game || typeof window === "undefined") return undefined;
  const host = window[AI_RUNTIME_BROWSER_TEST_HOST_KEY];
  if (host?.interactive) return host.game === game ? host.config.timing : undefined;
  return readSessionTiming();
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
