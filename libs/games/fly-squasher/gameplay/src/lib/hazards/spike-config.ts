import { FlySquasherLevelEnum } from "@fuzzy-waddle/fly-squasher-protocol";

export interface SpikeLevelConfig {
  maxConcurrentSpikes: number;
  spawnIntervalMs: number;
  minSpawnIntervalMs: number;
  telegraphDurationMs: number;
  activeDurationMs: number;
  retractDurationMs: number;
  pathBiasProbability: number;
  spikeRadiusPx: number;
}

export const SPIKE_CONSTANTS = {
  stunDurationMs: 650,
  initialSpawnDelayMs: 900,
  minSpacingMultiplier: 2.3,
  edgeMarginPx: 48,
  topMarginPx: 80,
  bottomMarginPx: 64,
  flyLookaheadMinPx: 55,
  flyLookaheadMaxPx: 115,
  flyHorizontalJitterPx: 44,
  flyDepth: 10,
  spikeDepth: 20,
  hudDepth: 50
} as const;

export const SPIKE_LEVEL_CONFIGS: Record<FlySquasherLevelEnum, SpikeLevelConfig> = {
  [FlySquasherLevelEnum.StartSquashing]: {
    maxConcurrentSpikes: 2,
    spawnIntervalMs: 2600,
    minSpawnIntervalMs: 1400,
    telegraphDurationMs: 850,
    activeDurationMs: 1800,
    retractDurationMs: 300,
    pathBiasProbability: 0.45,
    spikeRadiusPx: 32
  },
  [FlySquasherLevelEnum.BuzzkillBlitz]: {
    maxConcurrentSpikes: 3,
    spawnIntervalMs: 1900,
    minSpawnIntervalMs: 1100,
    telegraphDurationMs: 750,
    activeDurationMs: 2000,
    retractDurationMs: 300,
    pathBiasProbability: 0.55,
    spikeRadiusPx: 32
  },
  [FlySquasherLevelEnum.BossyBonanza]: {
    maxConcurrentSpikes: 3,
    spawnIntervalMs: 1800,
    minSpawnIntervalMs: 1050,
    telegraphDurationMs: 700,
    activeDurationMs: 2100,
    retractDurationMs: 300,
    pathBiasProbability: 0.7,
    spikeRadiusPx: 34
  },
  [FlySquasherLevelEnum.BeDoomed]: {
    maxConcurrentSpikes: 4,
    spawnIntervalMs: 1400,
    minSpawnIntervalMs: 900,
    telegraphDurationMs: 600,
    activeDurationMs: 2300,
    retractDurationMs: 300,
    pathBiasProbability: 0.75,
    spikeRadiusPx: 34
  }
};

export function getSpikeLevelConfig(level: FlySquasherLevelEnum): SpikeLevelConfig {
  return SPIKE_LEVEL_CONFIGS[level] ?? SPIKE_LEVEL_CONFIGS[FlySquasherLevelEnum.StartSquashing];
}
