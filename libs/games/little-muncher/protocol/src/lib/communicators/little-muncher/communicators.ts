export type LittleMuncherCommunicatorType = "move" | "score" | "pause" | "timeClimbing" | "reset" | "worldSync";

export interface LittleMuncherCommunicatorScoreEvent {
  score: number;
  stage: "game" | "final";
}

export interface LittleMuncherCommunicatorClimbingEvent {
  timeClimbing: number;
}

export interface LittleMuncherCommunicatorPauseEvent {
  pause: boolean;
}

export interface LittleMuncherCommunicatorResetEvent {
  reset: boolean;
  seed?: string;
}

export type LittleMuncherObjectKind = "obstacle" | "powerUp";

export type LittleMuncherObjectType = "bird" | "tree" | "rock" | "cake1" | "cake2" | "cake3" | "cake4";

export interface LittleMuncherWorldObjectSnapshot {
  id: number;
  kind: LittleMuncherObjectKind;
  type: LittleMuncherObjectType;
  /** Horizontal position normalized to 0..1 of the player's worldWidth */
  xNorm: number;
  /** Vertical position normalized to 0..1 of the player's viewport height */
  yNorm: number;
  bounced: boolean;
  hasBird?: boolean;
  birdFlying?: boolean;
}

export interface LittleMuncherWorldEffectEvent {
  kind: "pickup" | "impact" | "smash";
  xNorm: number;
  yNorm: number;
  score?: number;
}

export interface LittleMuncherCommunicatorWorldSyncEvent {
  seed: string;
  objects: LittleMuncherWorldObjectSnapshot[];
  health: number;
  poweredUp: boolean;
  worldSpeedPerFrame: number;
  gameOver?: "victory" | "defeat" | null;
  effect?: LittleMuncherWorldEffectEvent;
}

export enum LittleMuncherGatewayEvent {
  LittleMuncherRoom = "little-muncher-spectate-room",
  LittleMuncherAction = "little-muncher-action",
  Spectator = "little-muncher-spectator"
}
