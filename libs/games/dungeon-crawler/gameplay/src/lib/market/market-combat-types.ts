import type { MarketDifficulty } from "./market-difficulty";

export interface MarketPoint {
  x: number;
  y: number;
}

export interface MarketRect extends MarketPoint {
  width: number;
  height: number;
}

export type MarketEnemyKind = "slime" | "bat" | "archer" | "spore" | "sentinel" | "lizard" | "faune" | "till" | "bram";

export interface MarketEnemySpawn extends MarketPoint {
  id: string;
  kind: MarketEnemyKind;
  requiresDifficulty?: Exclude<MarketDifficulty, "story">;
}

export interface MarketEncounter {
  bounds: MarketRect;
  enemies: readonly MarketEnemySpawn[];
  bays?: readonly MarketPoint[];
  barrels?: readonly MarketPoint[];
  cover?: readonly MarketRect[];
  practice?: boolean;
}

export type MarketSnack = "apple-bread" | "pepper-toast";

export interface MarketCombatOptions {
  charm?: "swing" | "dodge";
  snack?: MarketSnack;
  pulseUnlocked?: boolean;
  pulseTuned?: boolean;
  courierPin?: boolean;
}

export interface MarketCombatInput {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  attack: boolean;
  dodge: boolean;
  pulse: boolean;
  tea: boolean;
}

export type MarketCombatCue =
  | `warn-${MarketEnemyKind | "wick"}`
  | "swing-hit"
  | "swing-miss"
  | "dodge"
  | "dodge-pass"
  | "hit"
  | "tea"
  | "pulse"
  | "stagger"
  | "parcel"
  | "barrel"
  | "clear"
  | "defeat";

export interface MarketCombatEvent extends MarketPoint {
  type: MarketCombatCue;
  enemyId?: string;
  direction?: MarketPoint;
}

export interface MarketCombatFrame {
  velocityOverride: MarketPoint | null;
  events: MarketCombatEvent[];
}

export type MarketWarningStyle = MarketEnemyKind | "wick-wall" | "wick-circle";

export type MarketAttackArea =
  | { shape: "circle"; center: MarketPoint; radius: number }
  | { shape: "lane"; from: MarketPoint; to: MarketPoint; radius: number }
  | {
      shape: "wall";
      left: number;
      right: number;
      y: number;
      gapX: number;
      gapRadius: number;
      radius: number;
    };

export interface MarketCombatWarning {
  style: MarketWarningStyle;
  area: MarketAttackArea;
  progress: number;
  active: boolean;
  enemyId?: string;
}

export interface MarketEnemy extends MarketEnemySpawn {
  difficulty: MarketDifficulty;
  hp: number;
  maxHp: number;
  phase: "idle" | "warning" | "attack" | "recover";
  phaseStarted: number;
  phaseUntil: number;
  area?: MarketAttackArea;
  extraAreas?: readonly Extract<MarketAttackArea, { shape: "lane" }>[];
  facing: MarketPoint;
  hitAt: number;
  landedHit: boolean;
  hopDir?: MarketPoint;
  hopUntil?: number;
  hopIndex: number;
  attackCount: number;
  moved?: boolean;
  stunnedUntil?: number;
}

export interface MarketBay extends MarketPoint {
  lit: boolean;
}

export interface MarketBarrel extends MarketPoint {
  broken: boolean;
}
