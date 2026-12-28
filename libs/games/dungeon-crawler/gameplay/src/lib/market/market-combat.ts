import {
  clamp,
  escapeAttackArea,
  inside,
  magnitude,
  offset,
  overlaps,
  stopAtCover,
  unit
} from "./market-combat-geometry";
import {
  approachMarketPlayer,
  prepareMarketEnemyAttack,
  recoverMarketEnemy,
  spawnMarketEnemy,
  stepMarketEnemyAttack
} from "./market-combat-enemy";
import { interceptMarketAttack } from "./market-combat-interception";
import type {
  MarketBarrel,
  MarketBay,
  MarketCombatCue,
  MarketCombatEvent,
  MarketCombatFrame,
  MarketCombatInput,
  MarketCombatOptions,
  MarketCombatWarning,
  MarketEncounter,
  MarketEnemy,
  MarketPoint,
  MarketSnack
} from "./market-combat-types";
import { MarketWickHazards } from "./market-wick-hazards";
import { marketDifficultySettings, type MarketDifficulty } from "./market-difficulty";

export type {
  MarketCombatCue,
  MarketCombatEvent,
  MarketCombatFrame,
  MarketCombatInput,
  MarketCombatOptions,
  MarketEncounter,
  MarketEnemy,
  MarketPoint,
  MarketRect
} from "./market-combat-types";

const ATTACK_RECOVERY = 340;
const ATTACK_QUEUE = 120;
const DODGE_PROTECTION = 200;
const STAGGER_REQUIRED = 4;
const PARCELS_REQUIRED = 3;

export class MarketCombat {
  hearts = 4;
  maxHearts = 4;
  tea = 2;
  cleared = false;
  parcelsDelivered = 0;
  targetId: string | null = null;
  enemies: MarketEnemy[] = [];
  bays: MarketBay[] = [];
  barrels: MarketBarrel[] = [];
  facing: MarketPoint = { x: 0, y: 1 };

  private now = 0;
  private difficulty: MarketDifficulty = "normal";
  private encounter: MarketEncounter | null = null;
  private events: MarketCombatEvent[] = [];
  private attackAt = 0;
  private queuedAttack: { aim: MarketPoint | null } | null = null;
  private heldAttack = false;
  private heldTea = false;
  private dodgeAt = 0;
  private dodgeDuration = 800;
  private dodgeUntil = 0;
  private dodgeVelocity: MarketPoint = { x: 0, y: 0 };
  private pulseAt = 0;
  private graceUntil = 0;
  private recoilUntil = 0;
  private recoilVelocity: MarketPoint = { x: 0, y: 0 };
  private pepperReady = false;
  private pepperUsed = false;
  private snack?: MarketSnack;
  private stagger = 0;
  private readonly wick = new MarketWickHazards();

  get graceRemaining(): number {
    return Math.max(0, this.graceUntil - this.now);
  }

  get dodgeProgress(): number {
    return clamp(1 - (this.dodgeAt - this.now) / this.dodgeDuration, 0, 1);
  }

  get maxTea(): number {
    return marketDifficultySettings[this.difficulty].tea;
  }

  get staggerProgress(): number {
    return this.stagger / STAGGER_REQUIRED;
  }

  get warnings(): MarketCombatWarning[] {
    const warnings: MarketCombatWarning[] = [];
    for (const enemy of this.enemies) {
      if (!enemy.area || enemy.hp <= 0) continue;
      const progress = clamp((this.now - enemy.phaseStarted) / (enemy.phaseUntil - enemy.phaseStarted), 0, 1);
      const active = enemy.phase === "attack";
      warnings.push({ style: enemy.kind, area: enemy.area, enemyId: enemy.id, active, progress });
      for (const extra of enemy.extraAreas ?? []) {
        warnings.push({ style: enemy.kind, area: extra, enemyId: enemy.id, active, progress });
      }
    }
    const wickWarning = this.wick.warning(this.now);
    if (wickWarning) warnings.push(wickWarning);
    return warnings;
  }

  enter(encounter: MarketEncounter | null, difficulty: MarketDifficulty = this.difficulty): void {
    this.difficulty = difficulty;
    this.updateSupplyLimits();
    this.encounter = encounter;
    this.enemies =
      encounter?.enemies
        .filter(
          ({ requiresDifficulty }) => !requiresDifficulty || difficulty === "hard" || difficulty === requiresDifficulty
        )
        .map((enemy, index) => spawnMarketEnemy(enemy, this.now, index, difficulty)) ?? [];
    this.bays = encounter?.bays?.map((bay) => ({ ...bay, lit: false })) ?? [];
    this.barrels = encounter?.barrels?.map((barrel) => ({ ...barrel, broken: false })) ?? [];
    this.cleared = false;
    this.parcelsDelivered = 0;
    this.stagger = 0;
    this.targetId = null;
    this.attackAt = this.now;
    this.queuedAttack = null;
    this.heldAttack = false;
    this.heldTea = false;
    this.dodgeAt = this.now;
    this.dodgeUntil = this.now;
    this.graceUntil = this.now;
    this.recoilUntil = this.now;
    this.pulseAt = this.now;
    this.wick.reset();
  }

  restock(snack?: MarketSnack): void {
    this.snack = snack;
    this.updateSupplyLimits();
    this.hearts = this.maxHearts;
    this.tea = this.maxTea;
    this.pepperUsed = false;
    this.pepperReady = false;
  }

  step(
    delta: number,
    player: MarketPoint,
    input: MarketCombatInput,
    options: MarketCombatOptions = {}
  ): MarketCombatFrame {
    this.events = [];
    if (!this.hearts) return { velocityOverride: null, events: this.events };
    const priorTime = this.now;
    this.now += Math.max(0, delta);
    this.updateSnack(options.snack);
    const move = unit({ x: input.moveX, y: input.moveY });
    const aim = unit({ x: input.aimX, y: input.aimY });
    const explicitAim = magnitude(aim) > 0;
    if (explicitAim) this.facing = aim;
    else if (magnitude(move)) this.facing = move;

    const active = !!this.encounter && !this.cleared && inside(player, this.encounter.bounds);
    const target = active ? this.findTarget(player) : undefined;
    this.targetId = target?.id ?? null;
    if (input.tea && !this.heldTea && this.tea && this.hearts < this.maxHearts) {
      this.hearts++;
      this.tea--;
      this.emit("tea", player);
    }
    this.heldTea = input.tea;
    if (input.dodge && this.now >= this.dodgeAt) this.dodge(player, move, options);
    if (active && input.pulse && options.pulseUnlocked && this.now >= this.pulseAt)
      this.pulse(player, options.pulseTuned);
    if (active && !this.cleared) this.attack(player, input.attack, explicitAim, target, options);
    if (active && this.encounter && !this.cleared) {
      this.advanceEnemies(this.encounter, player, priorTime);
      if (!this.cleared && this.hearts && !this.encounter.practice) {
        this.wick.step(
          this.now,
          this.encounter.bounds,
          player,
          this.parcelsDelivered,
          () => this.emit("warn-wick", player),
          (source) => this.hurt(player, source) !== "protected"
        );
      }
    } else if (this.encounter && !this.cleared) {
      this.pauseEncounter(this.now - priorTime);
    }
    const velocityOverride =
      this.now < this.recoilUntil ? this.recoilVelocity : this.now < this.dodgeUntil - 20 ? this.dodgeVelocity : null;
    return { velocityOverride, events: this.events };
  }

  private updateSnack(snack: MarketSnack | undefined): void {
    if (!snack || this.snack === snack) return;
    this.snack = snack;
    this.updateSupplyLimits();
    this.pepperUsed = false;
    this.pepperReady = false;
  }

  private updateSupplyLimits(): void {
    this.maxHearts = marketDifficultySettings[this.difficulty].hearts + Number(this.snack === "apple-bread");
    this.hearts = Math.min(this.hearts, this.maxHearts);
    this.tea = Math.min(this.tea, this.maxTea);
  }

  private pauseEncounter(elapsed: number): void {
    for (const enemy of this.enemies) {
      enemy.phaseStarted += elapsed;
      enemy.phaseUntil += elapsed;
      if (enemy.hopUntil !== undefined) enemy.hopUntil += elapsed;
      if (enemy.stunnedUntil !== undefined) enemy.stunnedUntil += elapsed;
    }
    this.wick.pause(elapsed);
  }

  private emit(type: MarketCombatCue, point: MarketPoint, enemyId?: string, direction?: MarketPoint): void {
    this.events.push({ type, x: point.x, y: point.y, enemyId, direction });
  }

  private findTarget(player: MarketPoint): MarketEnemy | undefined {
    let bestDistance = 70;
    let target: MarketEnemy | undefined;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      const toward = offset(player, enemy);
      const distance = magnitude(toward);
      const direction = unit(toward);
      if (distance > bestDistance || this.facing.x * direction.x + this.facing.y * direction.y < 0.3) continue;
      if (!this.hasLine(player, enemy)) continue;
      target = enemy;
      bestDistance = distance;
    }
    return target;
  }

  private hasLine(from: MarketPoint, to: MarketPoint): boolean {
    return stopAtCover(from, to, this.encounter?.cover ?? []) === to;
  }

  private dodge(player: MarketPoint, move: MarketPoint, options: MarketCombatOptions): void {
    let direction = move;
    if (!magnitude(direction)) {
      const threat = this.warnings
        .filter((warning) => overlaps(player, warning.area))
        .sort((a, b) => Number(b.active) - Number(a.active) || b.progress - a.progress)[0];
      const enemy = this.enemies
        .filter((candidate) => candidate.hp > 0)
        .sort((a, b) => magnitude(offset(player, a)) - magnitude(offset(player, b)))[0];
      if (threat) direction = escapeAttackArea(player, threat.area, this.encounter?.bounds);
      if (!magnitude(direction) && enemy) direction = unit(offset(enemy, player));
      if (!magnitude(direction)) direction = { x: -this.facing.x, y: -this.facing.y };
    }
    this.dodgeVelocity = { x: direction.x * 235, y: direction.y * 235 };
    this.dodgeDuration = (options.charm === "dodge" ? 570 : 800) - (options.courierPin ? 120 : 0);
    this.dodgeAt = this.now + this.dodgeDuration;
    this.dodgeUntil = this.now + DODGE_PROTECTION;
    if (this.snack === "pepper-toast" && !this.pepperUsed) this.pepperReady = true;
    this.emit("dodge", player, undefined, direction);
  }

  private attack(
    player: MarketPoint,
    held: boolean,
    explicitAim: boolean,
    target: MarketEnemy | undefined,
    options: MarketCombatOptions
  ): void {
    if (held && !this.heldAttack && this.attackAt - this.now <= ATTACK_QUEUE) {
      this.queuedAttack = { aim: explicitAim ? this.facing : null };
    }
    this.heldAttack = held;
    if ((!held && !this.queuedAttack) || this.now < this.attackAt || this.now < this.dodgeUntil - 20) return;
    const queuedAim = this.queuedAttack?.aim;
    this.queuedAttack = null;
    this.attackAt = this.now + ATTACK_RECOVERY;
    if (queuedAim) this.facing = queuedAim;
    else if (!explicitAim && target && magnitude(offset(player, target))) this.facing = unit(offset(player, target));
    const wide = options.charm === "swing";
    const struck = this.enemies.filter((enemy) => {
      if (enemy.hp <= 0) return false;
      const toward = offset(player, enemy);
      const distance = magnitude(toward);
      const direction = unit(toward);
      const radius = enemy.kind === "bram" ? 12 : 0;
      const dot = direction.x * this.facing.x + direction.y * this.facing.y;
      return (
        distance <= (wide ? 47 : 38) + radius &&
        (!distance || dot >= (wide ? 0.18 : 0.48)) &&
        this.hasLine(player, enemy)
      );
    });
    if (!struck.length) {
      this.emit("swing-miss", player, undefined, this.facing);
      return;
    }
    const damage = this.pepperReady ? 2 : 1;
    this.pepperUsed ||= this.pepperReady;
    this.pepperReady = false;
    for (const enemy of struck) {
      enemy.hitAt = this.now;
      this.emit("swing-hit", enemy, enemy.id, this.facing);
      if (enemy.kind === "bram") this.buildStagger(enemy, damage, player);
      else if (enemy.kind !== "till") enemy.hp = Math.max(0, enemy.hp - damage);
    }
    this.checkClear(player);
  }

  private pulse(player: MarketPoint, tuned = false): void {
    this.pulseAt = this.now + (tuned ? 1200 : 1700);
    this.emit("pulse", player);
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || magnitude(offset(player, enemy)) > 76 || !this.hasLine(player, enemy)) continue;
      if (enemy.kind === "bram") this.buildStagger(enemy, 2, player);
      else if (enemy.kind !== "till") {
        enemy.stunnedUntil = this.now + 780;
        recoverMarketEnemy(enemy, this.now, 780);
        this.emit("stagger", enemy, enemy.id);
      }
    }
  }

  private advanceEnemies(encounter: MarketEncounter, player: MarketPoint, priorTime: number): void {
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.phase === "idle" || enemy.phase === "recover") {
        if (enemy.phase === "recover" && this.now >= enemy.phaseUntil) enemy.phase = "idle";
        if (prepareMarketEnemyAttack(enemy, encounter, player, this.now))
          this.emit(`warn-${enemy.kind}`, enemy, enemy.id);
        else approachMarketPlayer(enemy, encounter, player, this.now - priorTime, this.now);
        continue;
      }

      const source = { x: enemy.x, y: enemy.y };
      const attack = stepMarketEnemyAttack(enemy, this.now, priorTime);
      if (!attack) continue;
      const { area, bay, barrel } = interceptMarketAttack(enemy, attack, this.bays, this.barrels);
      const hit = overlaps(player, area) || !!attack.extraAreas?.some((extra) => overlaps(player, extra));
      if (!enemy.landedHit && hit) {
        enemy.landedHit = true;
        this.hurt(player, source, enemy.id);
      }
      if (!this.hearts) break;
      if (bay) this.deliverParcel(enemy, player, bay);
      if (barrel) {
        barrel.broken = true;
        this.emit("barrel", barrel, enemy.id);
        recoverMarketEnemy(enemy, this.now);
        if (this.barrels.filter((candidate) => candidate.broken).length >= 2) {
          enemy.hp = 0;
          this.checkClear(player);
        }
      }
      if (this.cleared) break;
    }
  }

  private buildStagger(enemy: MarketEnemy, amount: number, player: MarketPoint): void {
    this.stagger += amount;
    if (this.stagger < STAGGER_REQUIRED) return;
    this.emit("stagger", enemy, enemy.id);
    this.deliverParcel(
      enemy,
      player,
      this.bays.find((bay) => !bay.lit)
    );
  }

  private deliverParcel(enemy: MarketEnemy, player: MarketPoint, bay?: MarketBay): void {
    if (bay) bay.lit = true;
    this.stagger = 0;
    this.parcelsDelivered++;
    recoverMarketEnemy(enemy, this.now, 1220);
    this.emit("parcel", bay ?? enemy, enemy.id);
    if (this.parcelsDelivered >= PARCELS_REQUIRED) {
      this.clear(player);
      return;
    }
    this.wick.afterParcel(this.now, this.parcelsDelivered);
  }

  private hurt(player: MarketPoint, source: MarketPoint, enemyId?: string): "dodge" | "hit" | "protected" {
    if (this.now < this.dodgeUntil) {
      this.emit("dodge-pass", player, enemyId);
      return "dodge";
    }
    if (this.now < this.graceUntil || !this.hearts) return "protected";
    this.hearts--;
    this.graceUntil = this.now + marketDifficultySettings[this.difficulty].hitGrace;
    this.recoilUntil = this.now + 95;
    const away = unit(offset(source, player));
    this.recoilVelocity = { x: away.x * 104, y: away.y * 104 };
    this.emit("hit", player, enemyId, { x: -away.x, y: -away.y });
    if (!this.hearts) this.emit("defeat", player);
    return "hit";
  }

  private checkClear(player: MarketPoint): void {
    if (this.enemies.length && this.enemies.every((enemy) => enemy.hp <= 0)) this.clear(player);
  }

  private clear(player: MarketPoint): void {
    this.cleared = true;
    this.targetId = null;
    this.wick.reset();
    this.emit("clear", player);
  }
}
