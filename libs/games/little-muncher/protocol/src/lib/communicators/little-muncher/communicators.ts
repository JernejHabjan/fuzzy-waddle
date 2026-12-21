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

export type LittleMuncherCharacterAnim = "character-walk-back" | "character-walk-left" | "character-walk-right";

export interface LittleMuncherWorldObjectSnapshot {
  id: number;
  kind: LittleMuncherObjectKind;
  type: LittleMuncherObjectType;
  /** Horizontal position normalized to 0..1 of the player's worldWidth */
  xNorm: number;
  /** Vertical position normalized to 0..1 of the player's viewport height */
  yNorm: number;
  /** Optional vertical velocity normalized to viewport height per ms (used for bounced objects) */
  vyNormPerMs?: number;
  bounced: boolean;
  hasBird?: boolean;
  birdFlying?: boolean;
}

export interface LittleMuncherWorldEffectEvent {
  id: number;
  kind: "pickup" | "impact" | "smash";
  xNorm: number;
  yNorm: number;
  score?: number;
}

export interface LittleMuncherCommunicatorWorldSyncEvent {
  seed: string;
  /** Monotonic player simulation clock in ms (advances only while unpaused and running) */
  simTimeMs: number;
  objects: LittleMuncherWorldObjectSnapshot[];
  health: number;
  poweredUp: boolean;
  worldSpeedPerFrame: number;
  /** Vertical scroll speed normalized to player viewport height per ms */
  scrollSpeedNormPerMs: number;
  /** Player character horizontal position normalized to 0..1 of worldWidth */
  characterXNorm: number;
  /** Player character movement animation key */
  characterAnim?: LittleMuncherCharacterAnim;
  /** Background tilePositionY normalized to player viewport height */
  bgScrollNorm: number;
  gameOver?: "victory" | "defeat" | null;
  effects?: LittleMuncherWorldEffectEvent[];
}

export enum LittleMuncherGatewayEvent {
  LittleMuncherRoom = "little-muncher-spectate-room",
  LittleMuncherAction = "little-muncher-action",
  Spectator = "little-muncher-spectator"
}
