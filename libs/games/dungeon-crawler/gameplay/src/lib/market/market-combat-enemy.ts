import {
  clamp,
  clampPoint,
  interpolate,
  laneEnd,
  magnitude,
  offset,
  stopAtCover,
  unit
} from "./market-combat-geometry";
import type {
  MarketAttackArea,
  MarketEncounter,
  MarketEnemy,
  MarketEnemyKind,
  MarketEnemySpawn,
  MarketPoint
} from "./market-combat-types";
import { marketDifficultySettings, type MarketDifficulty } from "./market-difficulty";

const enemyRules = {
  slime: { hp: 2, warning: 650, duration: 180, rest: 760, reach: 92, speed: 43, radius: 20 },
  bat: { hp: 2, warning: 650, duration: 350, rest: 820, reach: 128, speed: 61, radius: 11 },
  archer: { hp: 3, warning: 680, duration: 430, rest: 850, reach: 340, speed: 0, radius: 7 },
  spore: { hp: 2, warning: 800, duration: 240, rest: 1060, reach: 168, speed: 0, radius: 29 },
  sentinel: { hp: 3, warning: 820, duration: 400, rest: 1040, reach: 142, speed: 50, radius: 15 },
  till: { hp: 1, warning: 770, duration: 380, rest: 840, reach: 380, speed: 0, radius: 16 },
  bram: { hp: 1, warning: 1050, duration: 590, rest: 970, reach: 440, speed: 0, radius: 19 }
} satisfies Record<
  MarketEnemyKind,
  {
    hp: number;
    warning: number;
    duration: number;
    rest: number;
    reach: number;
    speed: number;
    radius: number;
  }
>;

export interface MarketEnemyAttack {
  area: MarketAttackArea;
  travel?: Extract<MarketAttackArea, { shape: "lane" }>;
}

export function spawnMarketEnemy(
  spawn: MarketEnemySpawn,
  now: number,
  index: number,
  difficulty: MarketDifficulty
): MarketEnemy {
  const hp = Math.max(1, enemyRules[spawn.kind].hp + marketDifficultySettings[difficulty].enemyHealth);
  return {
    ...spawn,
    difficulty,
    hp,
    maxHp: hp,
    phase: "idle",
    phaseStarted: now,
    phaseUntil: now + 380 + index * 270,
    facing: { x: 0, y: 1 },
    hitAt: -Infinity,
    landedHit: false
  };
}

export function recoverMarketEnemy(
  enemy: MarketEnemy,
  now: number,
  duration = enemyRules[enemy.kind].rest * marketDifficultySettings[enemy.difficulty].recovery
): void {
  enemy.phase = "recover";
  enemy.phaseStarted = now;
  enemy.phaseUntil = now + duration;
  enemy.area = undefined;
}

export function prepareMarketEnemyAttack(
  enemy: MarketEnemy,
  encounter: MarketEncounter,
  player: MarketPoint,
  now: number
): boolean {
  const rules = enemyRules[enemy.kind];
  const distance = magnitude(offset(enemy, player));
  if (distance > rules.reach || now < enemy.phaseUntil) return false;

  if (distance > 0) enemy.facing = unit(offset(enemy, player));
  enemy.phase = "warning";
  enemy.phaseStarted = now;
  enemy.phaseUntil = now + rules.warning * marketDifficultySettings[enemy.difficulty].warning;
  enemy.landedHit = false;
  const from = { x: enemy.x, y: enemy.y };
  const landing = clampPoint(player, encounter.bounds, 10);
  if (enemy.kind === "slime" || enemy.kind === "spore") {
    enemy.area = {
      shape: "circle",
      center: stopAtCover(from, landing, encounter.cover ?? [], rules.radius),
      radius: rules.radius
    };
  } else {
    const limits = { bat: 157, archer: 360, sentinel: 174, till: 238, bram: 440 };
    const end = laneEnd(from, enemy.facing, encounter.bounds, limits[enemy.kind]);
    const cover = enemy.kind === "bram" || enemy.kind === "till" ? [] : (encounter.cover ?? []);
    const radius = rules.radius;
    enemy.area = { shape: "lane", from, to: stopAtCover(from, end, cover, radius), radius };
  }
  return true;
}

export function approachMarketPlayer(
  enemy: MarketEnemy,
  encounter: MarketEncounter,
  player: MarketPoint,
  delta: number
): void {
  if (enemy.phase === "recover") return;
  const rules = enemyRules[enemy.kind];
  const distance = magnitude(offset(enemy, player));
  if (!rules.speed || distance <= rules.reach) return;
  enemy.facing = unit(offset(enemy, player));
  const speed = rules.speed * marketDifficultySettings[enemy.difficulty].enemySpeed;
  const move = Math.min(distance - rules.reach, (speed * delta) / 1000);
  const position = clampPoint(
    { x: enemy.x + enemy.facing.x * move, y: enemy.y + enemy.facing.y * move },
    encounter.bounds,
    10
  );
  const destination = stopAtCover(enemy, position, encounter.cover ?? [], 6);
  enemy.x = destination.x;
  enemy.y = destination.y;
}

export function stepMarketEnemyAttack(
  enemy: MarketEnemy,
  now: number,
  priorTime: number
): MarketEnemyAttack | undefined {
  const area = enemy.area;
  if (!area || (now < enemy.phaseUntil && enemy.phase === "warning")) return undefined;
  if (enemy.phase === "warning") {
    enemy.phase = "attack";
    enemy.phaseStarted = enemy.phaseUntil;
    enemy.phaseUntil += enemyRules[enemy.kind].duration;
  }

  const duration = enemy.phaseUntil - enemy.phaseStarted;
  const progress = clamp((now - enemy.phaseStarted) / duration, 0, 1);
  let result: MarketEnemyAttack | undefined;

  if (area.shape === "circle" && (enemy.kind === "spore" || progress === 1)) {
    if (enemy.kind !== "spore") {
      enemy.x = area.center.x;
      enemy.y = area.center.y;
    }
    result = { area };
  }
  if (area.shape === "lane") {
    const previousProgress = clamp((priorTime - enemy.phaseStarted) / duration, 0, 1);
    const from = interpolate(area.from, area.to, previousProgress);
    const to = interpolate(area.from, area.to, progress);
    const travel = { shape: "lane", from, to, radius: area.radius } as const;
    if (enemy.kind !== "archer") {
      enemy.x = to.x;
      enemy.y = to.y;
    }
    result = { area: travel, travel };
  }
  if (now >= enemy.phaseUntil) recoverMarketEnemy(enemy, now);
  return result;
}
