import { BaseGameState, type BaseData } from "@fuzzy-waddle/platform-game-sessions";
import type { LittleMuncherCommunicatorWorldSyncEvent } from "../../communicators/little-muncher/communicators";

export function createLittleMuncherSeed(): string {
  const randomUuid = globalThis.crypto?.randomUUID?.();
  if (randomUuid) return randomUuid;
  return `lm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class LittleMuncherGameState extends BaseGameState<LittleMuncherGameStateData> {
  constructor(data?: LittleMuncherGameStateData) {
    super(data as LittleMuncherGameStateData);
  }

  override resetData(seed?: string) {
    super.resetData();
    this.data = {
      climbedHeight: 0,
      score: 0,
      pause: false,
      seed: seed ?? createLittleMuncherSeed()
    };
  }
}

export interface LittleMuncherGameStateData extends BaseData {
  climbedHeight: number;
  pause: boolean;
  score: number;
  seed?: string;
  worldSnapshot?: LittleMuncherCommunicatorWorldSyncEvent;
}
