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
  MarketPoint,
  MarketRect
} from "./market-combat-types";
import { marketDifficultySettings, type MarketDifficulty } from "./market-difficulty";

const enemyRules = {
  slime: { hp: 2, warning: 650, duration: 180, rest: 760, reach: 92, speed: 43, radius: 20 },
  bat: { hp: 2, warning: 650, duration: 350, rest: 820, reach: 128, speed: 61, radius: 11 },
  archer: { hp: 3, warning: 680, duration: 430, rest: 850, reach: 340, speed: 0, radius: 7 },
  spore: { hp: 2, warning: 800, duration: 240, rest: 1060, reach: 168, speed: 0, radius: 29 },
  sentinel: { hp: 3, warning: 820, duration: 400, rest: 1040, reach: 142, speed: 50, radius: 15 },
  lizard: { hp: 2, warning: 660, duration: 290, rest: 740, reach: 136, speed: 78, radius: 12 },
  faune: { hp: 6, warning: 640, duration: 420, rest: 1050, reach: 300, speed: 84, radius: 8 },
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

const lizardHopWeights = [-1, 1, -0.75, 0.9] as const;
const fauneFanAngle = 0.35;

export interface MarketEnemyAttack {
  area: MarketAttackArea;
  travel?: Extract<MarketAttackArea, { shape: "lane" }>;
  extraAreas?: readonly Extract<MarketAttackArea, { shape: "lane" }>[];
}

function rotateVector(vector: MarketPoint, angle: number): MarketPoint {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: vector.x * cos - vector.y * sin, y: vector.x * sin + vector.y * cos };
}

function buildLane(
  from: MarketPoint,
  direction: MarketPoint,
  encounter: MarketEncounter,
  limit: number,
  radius: number,
  ignoreCover = false
): Extract<MarketAttackArea, { shape: "lane" }> {
  const end = laneEnd(from, direction, encounter.bounds, limit);
  const cover = ignoreCover ? [] : (encounter.cover ?? []);
  return { shape: "lane", from, to: stopAtCover(from, end, cover, radius), radius };
}

function blockedByCover(point: MarketPoint, cover: readonly MarketRect[], clearance: number): boolean {
  return cover.some(
    (rect) =>
      point.x > rect.x - clearance &&
      point.x < rect.x + rect.width + clearance &&
      point.y > rect.y - clearance &&
      point.y < rect.y + rect.height + clearance
  );
}

function moveWithCover(
  enemy: MarketEnemy,
  direction: MarketPoint,
  distance: number,
  encounter: MarketEncounter
): number {
  const cover = encounter.cover ?? [];
  const clearance = 6;
  const start = { x: enemy.x, y: enemy.y };
  const target = clampPoint(
    { x: enemy.x + direction.x * distance, y: enemy.y + direction.y * distance },
    encounter.bounds,
    10
  );
  let x = enemy.x;
  let y = enemy.y;
  const tryX = { x: target.x, y };
  if (!blockedByCover(tryX, cover, clearance) && stopAtCover({ x, y }, tryX, cover, clearance) === tryX) {
    x = target.x;
  }
  const tryY = { x, y: target.y };
  if (!blockedByCover(tryY, cover, clearance) && stopAtCover({ x, y }, tryY, cover, clearance) === tryY) {
    y = target.y;
  }
  enemy.x = x;
  enemy.y = y;
  return magnitude(offset(start, enemy));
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
    landedHit: false,
    hopIndex: index,
    attackCount: 0,
    moved: false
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
  enemy.extraAreas = undefined;
  enemy.moved = false;
  if (enemy.kind === "faune") {
    enemy.hopIndex++;
    enemy.hopUntil = now + duration;
  }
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

  const facing = distance > 0 ? unit(offset(enemy, player)) : enemy.facing;
  const from = { x: enemy.x, y: enemy.y };
  let area: MarketAttackArea;
  let extraAreas: Extract<MarketAttackArea, { shape: "lane" }>[] | undefined;

  if (enemy.kind === "slime" || enemy.kind === "spore") {
    const landing = clampPoint(player, encounter.bounds, 10);
    area = {
      shape: "circle",
      center: stopAtCover(from, landing, encounter.cover ?? [], rules.radius),
      radius: rules.radius
    };
  } else {
    const limits = { bat: 157, archer: 360, sentinel: 174, lizard: 148, faune: 320, till: 238, bram: 440 };
    const ignoreCover = enemy.kind === "bram" || enemy.kind === "till";
    const lane = buildLane(from, facing, encounter, limits[enemy.kind], rules.radius, ignoreCover);
    if (
      (enemy.kind === "faune" && magnitude(offset(lane.from, lane.to)) < 28) ||
      (enemy.kind === "lizard" && magnitude(offset(lane.from, lane.to)) < 20)
    ) {
      return false;
    }
    area = lane;
    if (
      enemy.kind === "faune" &&
      (enemy.hp <= Math.ceil(enemy.maxHp / 2) || (enemy.difficulty === "hard" && enemy.attackCount % 2 === 1))
    ) {
      extraAreas = [-fauneFanAngle, fauneFanAngle]
        .map((angle) => buildLane(from, rotateVector(facing, angle), encounter, limits.faune, rules.radius))
        .filter((extra) => magnitude(offset(extra.from, extra.to)) >= 20);
    }
  }

  enemy.facing = facing;
  enemy.phase = "warning";
  enemy.phaseStarted = now;
  enemy.phaseUntil = now + rules.warning * marketDifficultySettings[enemy.difficulty].warning;
  enemy.landedHit = false;
  enemy.area = area;
  enemy.extraAreas = extraAreas?.length ? extraAreas : undefined;
  enemy.attackCount++;
  enemy.moved = false;
  return true;
}

export function approachMarketPlayer(
  enemy: MarketEnemy,
  encounter: MarketEncounter,
  player: MarketPoint,
  delta: number,
  now = 0
): void {
  enemy.moved = false;
  if (enemy.stunnedUntil !== undefined && now < enemy.stunnedUntil) return;
  if (enemy.phase === "recover") {
    if (enemy.kind === "faune") {
      if (now - enemy.phaseStarted < 140) return;
    } else if (enemy.kind === "lizard") {
      if (now - enemy.phaseStarted < 340) return;
    } else {
      return;
    }
  }
  const rules = enemyRules[enemy.kind];
  const toward = offset(enemy, player);
  const distance = magnitude(toward);
  if (!rules.speed) return;
  const speed = rules.speed * marketDifficultySettings[enemy.difficulty].enemySpeed;
  const step = (speed * delta) / 1000;

  if (enemy.kind === "lizard") {
    if (!enemy.hopDir || enemy.hopUntil === undefined || now >= enemy.hopUntil) {
      enemy.hopIndex++;
      const aim = distance > 0 ? unit(toward) : { x: 1, y: 0 };
      const side = lizardHopWeights[enemy.hopIndex % lizardHopWeights.length]!;
      const approachWeight = distance > rules.reach ? 0.9 : 0.35;
      enemy.hopDir = unit({
        x: aim.x * approachWeight - aim.y * side,
        y: aim.y * approachWeight + aim.x * side
      });
      enemy.hopUntil = now + 420;
    }
    const moved = moveWithCover(enemy, enemy.hopDir, step, encounter);
    if (step > 0 && moved < step * 0.3) {
      enemy.hopIndex++;
      enemy.hopDir = unit(rotateVector(enemy.hopDir, 1.65));
      enemy.hopUntil = now + 260;
    }
    enemy.facing = enemy.hopDir;
    enemy.moved = step > 0 && moved > step * 0.1;
    return;
  }

  if (enemy.kind === "faune") {
    const aim = distance > 0 ? unit(toward) : { x: 0, y: 1 };
    const blocked = stopAtCover(enemy, player, encounter.cover ?? [], 6) !== player;
    if (enemy.hopUntil === undefined || now >= enemy.hopUntil) {
      enemy.hopIndex++;
      enemy.hopUntil = now + 680;
    }
    const side = enemy.hopIndex % 2 === 0 ? 1 : -1;
    const strafe = { x: -aim.y * side, y: aim.x * side };
    let moveDir: MarketPoint | undefined;
    if (blocked) {
      moveDir = strafe;
    } else if (distance < 92) {
      moveDir = unit({ x: -aim.x * 0.8 + strafe.x * 0.65, y: -aim.y * 0.8 + strafe.y * 0.65 });
    } else if (distance > 210) {
      moveDir = unit({ x: aim.x * 0.85 + strafe.x * 0.45, y: aim.y * 0.85 + strafe.y * 0.45 });
    } else if (now < enemy.phaseUntil) {
      moveDir = strafe;
    }
    if (!moveDir) {
      enemy.facing = aim;
      return;
    }
    const moved = moveWithCover(enemy, moveDir, step, encounter);
    if (step > 0 && moved < step * 0.3) {
      enemy.hopIndex++;
      enemy.hopUntil = now + 420;
    }
    const isMoving = step > 0 && moved > step * 0.1;
    enemy.facing = isMoving ? moveDir : aim;
    enemy.moved = isMoving;
    return;
  }

  if (distance <= rules.reach) return;
  enemy.facing = unit(toward);
  const move = Math.min(distance - rules.reach, step);
  enemy.moved = move > 0 && moveWithCover(enemy, enemy.facing, move, encounter) > move * 0.1;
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
    if (enemy.kind !== "archer" && enemy.kind !== "faune") {
      enemy.x = to.x;
      enemy.y = to.y;
    }
    const extraAreas = enemy.extraAreas?.map((extra) => ({
      shape: "lane" as const,
      from: interpolate(extra.from, extra.to, previousProgress),
      to: interpolate(extra.from, extra.to, progress),
      radius: extra.radius
    }));
    result = { area: travel, travel, extraAreas };
  }
  if (now >= enemy.phaseUntil) recoverMarketEnemy(enemy, now);
  return result;
}
