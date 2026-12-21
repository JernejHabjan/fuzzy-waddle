import Phaser from "phaser";
import { Subscription } from "rxjs";
import {
  computeDayNightDamageMultiplier,
  computeEffectiveVisionRange,
  computeRestingHealPerSecond,
  DAY_NIGHT_RESTING_SUPPORT_RADIUS_TILES,
  DAY_NIGHT_SLEEPING_AGGRO_RANGE,
  DEFAULT_DAY_NIGHT_CYCLE_DURATION_MS,
  getDayNightPhaseSummary,
  getLightPoolRadiusTiles,
  isDiurnalSleepMob,
  isDiurnalSleepWildlife,
  isNightPhase,
  isRestingSupportStructure,
  resolveDayNightPhase,
  resolveNormalizedCycleTime
} from "@fuzzy-waddle/probable-waffle-gameplay";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import {
  FactionType,
  ObjectNames,
  type ProbableWaffleDayNightAsymmetryProfile,
  type ProbableWaffleDayNightCycleMode,
  type ProbableWaffleDayNightPhase,
  resolveMatchDayNightMode
} from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { DistanceHelper } from "../../../library/distance-helper";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { SkaduweeOwlSfx } from "../../../prefabs/characters/skaduwee/skaduwee-owl/SkaduweeOwlSfx";
import { AudioSprites } from "../../../sfx/audio-sprites";
import { EnvironmentSfx } from "../../../sfx/environment-sfx";
import type GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { AudioService } from "../audio.service";
import { getSceneService } from "../scene-component-helpers";
import { SimulationTickService } from "../simulation-tick.service";
import { getSimulationNow } from "../simulation-time";
import { registerDayNightRuntimeHooks, unregisterDayNightRuntimeHooks } from "./day-night-cycle-accessor";
import { DayNightLightPoolManager } from "./day-night-light-pool-manager";
import { DayNightSleepOverlay } from "./day-night-sleep-overlay";

export type DayNightClockState = {
  enabled: boolean;
  normalizedTime: number;
  displayText: string;
  phase: ProbableWaffleDayNightPhase;
  phaseLabel: string;
  tooltip: string;
};

/**
 * Deterministic gameplay authority for the day-night cycle.
 * Driven strictly by SimulationTickService (decoupled from graphics lighting settings) so multiplayer,
 * AI, save/load, vision, sleeping neutrals, nocturnal threats, and resting recovery stay deterministic.
 */
export class DayNightCycleService {
  static readonly PhaseChangedEvent = "day-night:phase-changed";
  private static readonly HeartbeatIntervalMs = 1_000;
  private static readonly OutOfCombatRestWindowMs = 5_000;

  private readonly enabled: boolean;
  private readonly mode: ProbableWaffleDayNightCycleMode;
  private readonly durationMs: number;
  private readonly startTimeNormalized: number;
  private readonly asymmetryProfile: ProbableWaffleDayNightAsymmetryProfile;
  private readonly wokenActorIds = new Set<string>();
  private readonly sleepOverlay: DayNightSleepOverlay;
  private readonly lightPoolManager: DayNightLightPoolManager;
  private cachedLightEmitters: Array<{ actor: Phaser.GameObjects.GameObject; radius: number }> = [];
  private lightEmittersCacheReady = false;

  private elapsedMs: number;
  private normalizedTime: number;
  private phase: ProbableWaffleDayNightPhase;
  private heartbeatAccumulatorMs = 0;
  private tickSubscription?: Subscription;

  constructor(
    private readonly scene: GameProbableWaffleScene,
    initialElapsedMs?: number,
    simTickService?: SimulationTickService
  ) {
    const lighting = scene.mapInfo?.lighting;
    const cycle = lighting?.dayNightCycle;
    const isCampaign = Boolean(scene.baseGameData?.gameInstance?.gameInstanceMetadata?.data?.campaignContext);

    const lobbyDayNightMode = isCampaign
      ? "default"
      : resolveMatchDayNightMode(scene.baseGameData?.gameInstance?.gameMode?.data?.dayNightMode);

    this.enabled = (lighting?.enabled ?? true) && (lobbyDayNightMode !== "default" || (cycle?.enabled ?? true));
    this.mode = lobbyDayNightMode === "default" ? (cycle?.mode ?? "standard") : lobbyDayNightMode;
    this.durationMs = Math.max(1_000, cycle?.durationMs ?? DEFAULT_DAY_NIGHT_CYCLE_DURATION_MS);
    this.startTimeNormalized = cycle?.startTimeNormalized ?? 0;
    this.asymmetryProfile = cycle?.asymmetryProfile ?? (isCampaign ? "campaign" : "skirmish");
    this.elapsedMs = Math.max(0, initialElapsedMs ?? 0);
    this.normalizedTime = this.computeNormalizedTime();
    this.phase = resolveDayNightPhase(this.normalizedTime);
    this.sleepOverlay = new DayNightSleepOverlay(scene);
    this.lightPoolManager = new DayNightLightPoolManager(scene);
    registerDayNightRuntimeHooks(scene, this);

    const tickService = simTickService ?? this.tryGetSceneService(SimulationTickService);
    if (tickService && this.enabled) {
      this.tickSubscription = tickService.tick$.subscribe(() => {
        this.onSimulationTick(SimulationTickService.TICK_INTERVAL_MS);
      });
    }

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getPhase(): ProbableWaffleDayNightPhase {
    return this.phase;
  }

  getNormalizedTime(): number {
    return this.normalizedTime;
  }

  getElapsedMs(): number {
    return this.elapsedMs;
  }

  setElapsedMs(elapsedMs: number): void {
    this.elapsedMs = Math.max(0, elapsedMs);
    this.normalizedTime = this.computeNormalizedTime();
    const nextPhase = resolveDayNightPhase(this.normalizedTime);
    if (nextPhase !== this.phase) {
      this.phase = nextPhase;
      if (!isNightPhase(this.phase)) {
        this.wokenActorIds.clear();
        this.sleepOverlay.destroy();
      }
      this.lightPoolManager.sync(this.phase, this.elapsedMs);
      this.scene.events.emit(DayNightCycleService.PhaseChangedEvent, this.phase);
    }
  }

  getAsymmetryProfile(): ProbableWaffleDayNightAsymmetryProfile {
    return this.asymmetryProfile;
  }

  getClockState(): DayNightClockState {
    const summary = getDayNightPhaseSummary(this.phase, this.asymmetryProfile);
    return {
      enabled: this.enabled,
      normalizedTime: this.normalizedTime,
      displayText: this.formatClockText(this.normalizedTime),
      phase: this.phase,
      phaseLabel: summary.label,
      tooltip: summary.tooltip
    };
  }

  isActorSleeping(actor: Phaser.GameObjects.GameObject): boolean {
    if (!this.enabled || !isNightPhase(this.phase)) return false;
    if (!isGameObjectActiveInActiveScene(actor)) return false;
    if (!isDiurnalSleepMob(actor.name) && !isDiurnalSleepWildlife(actor.name)) return false;

    // Never put player-owned units to sleep involuntarily.
    if (this.isPlayableFactionOwned(actor)) return false;

    const health = getActorComponent(actor, HealthComponent);
    if (health?.killed) return false;

    const actorId = this.getActorKey(actor);
    return !this.wokenActorIds.has(actorId);
  }

  wakeActor(actor: Phaser.GameObjects.GameObject): void {
    const actorId = this.getActorKey(actor);
    if (!actorId || this.wokenActorIds.has(actorId)) return;
    this.wokenActorIds.add(actorId);
    this.sleepOverlay.removeActor(actor);
  }

  isActorInLightPool(actor: Phaser.GameObjects.GameObject): boolean {
    if (!this.enabled || !isGameObjectActiveInActiveScene(actor)) return false;
    if (!this.lightEmittersCacheReady) {
      this.refreshLightEmitterCache();
    }

    for (const emitter of this.cachedLightEmitters) {
      if (!isGameObjectActiveInActiveScene(emitter.actor)) continue;
      const health = getActorComponent(emitter.actor, HealthComponent);
      if (health?.killed) continue;
      const dist = DistanceHelper.getTileDistanceBetweenGameObjects(actor, emitter.actor);
      if (dist !== null && dist <= emitter.radius) {
        return true;
      }
    }
    return false;
  }

  getEffectiveVisionRange(actor: Phaser.GameObjects.GameObject, baseRange: number): number {
    if (!this.enabled || baseRange <= 0) return baseRange;
    return computeEffectiveVisionRange({
      baseRange,
      phase: this.phase,
      objectName: actor.name,
      factionType: this.getActorFaction(actor),
      asymmetryProfile: this.asymmetryProfile,
      isSleeping: this.isActorSleeping(actor),
      inLightPool: isNightPhase(this.phase) ? this.isActorInLightPool(actor) : false
    });
  }

  getAttackDamageMultiplier(attacker: Phaser.GameObjects.GameObject | undefined): number {
    if (!this.enabled || !attacker) return 1;
    return computeDayNightDamageMultiplier({
      phase: this.phase,
      objectName: attacker.name,
      factionType: this.getActorFaction(attacker),
      asymmetryProfile: this.asymmetryProfile
    });
  }

  private onSimulationTick(stepMs: number): void {
    if (this.mode === "standard") {
      this.elapsedMs += stepMs;
    }
    this.normalizedTime = this.computeNormalizedTime();
    const nextPhase = resolveDayNightPhase(this.normalizedTime);
    if (nextPhase !== this.phase) {
      const previousPhase = this.phase;
      this.phase = nextPhase;
      if (!isNightPhase(nextPhase)) {
        this.wokenActorIds.clear();
      }
      this.playPhaseTransitionAudio(previousPhase, nextPhase);
      this.scene.events.emit(DayNightCycleService.PhaseChangedEvent, nextPhase, previousPhase);
    }

    this.heartbeatAccumulatorMs += stepMs;
    if (this.heartbeatAccumulatorMs >= DayNightCycleService.HeartbeatIntervalMs) {
      const elapsedSec = this.heartbeatAccumulatorMs / 1_000;
      this.heartbeatAccumulatorMs = 0;
      this.runPeriodicEffects(elapsedSec);
    }
  }

  private runPeriodicEffects(elapsedSec: number): void {
    const actorIndex = this.tryGetSceneService(ActorIndexSystem);
    if (!actorIndex) return;

    const actors = actorIndex.getAllIdActors();
    const sleepingActors = new Set<Phaser.GameObjects.GameObject>();
    const supportStructures: Phaser.GameObjects.GameObject[] = [];
    const nextLightEmitters: Array<{ actor: Phaser.GameObjects.GameObject; radius: number }> = [];

    for (const actor of actors) {
      if (!isGameObjectActiveInActiveScene(actor)) continue;
      const health = getActorComponent(actor, HealthComponent);
      if (health?.killed) continue;

      const lightRadius = getLightPoolRadiusTiles(actor.name);
      if (lightRadius > 0) {
        nextLightEmitters.push({ actor, radius: lightRadius });
      }
      if (isRestingSupportStructure(actor.name)) {
        supportStructures.push(actor);
      }
      if (this.isActorSleeping(actor)) {
        if (this.hasCloseEnemyForSleepWake(actor, actorIndex)) {
          this.wakeActor(actor);
        } else {
          sleepingActors.add(actor);
        }
      }
    }

    this.cachedLightEmitters = nextLightEmitters;
    this.lightEmittersCacheReady = true;
    this.sleepOverlay.syncSleepingActors(sleepingActors);
    this.lightPoolManager.sync(this.phase, this.elapsedMs);
    this.applyVoluntaryRestingRecovery(actors, supportStructures, elapsedSec);
  }

  private refreshLightEmitterCache(): void {
    const actorIndex = this.tryGetSceneService(ActorIndexSystem);
    if (!actorIndex) return;
    const emitters: Array<{ actor: Phaser.GameObjects.GameObject; radius: number }> = [];
    for (const candidate of actorIndex.getAllIdActors()) {
      if (!isGameObjectActiveInActiveScene(candidate)) continue;
      const radius = getLightPoolRadiusTiles(candidate.name);
      if (radius <= 0) continue;
      const health = getActorComponent(candidate, HealthComponent);
      if (health?.killed) continue;
      emitters.push({ actor: candidate, radius });
    }
    this.cachedLightEmitters = emitters;
    this.lightEmittersCacheReady = true;
  }

  private hasCloseEnemyForSleepWake(actor: Phaser.GameObjects.GameObject, actorIndex: ActorIndexSystem): boolean {
    if (!isDiurnalSleepMob(actor.name)) return false;
    const enemies = actorIndex.getEnemyCandidates(actor);
    for (const enemy of enemies) {
      if (!isGameObjectActiveInActiveScene(enemy)) continue;
      const dist = DistanceHelper.getTileDistanceBetweenGameObjects(actor, enemy);
      if (dist !== null && dist <= DAY_NIGHT_SLEEPING_AGGRO_RANGE) {
        return true;
      }
    }
    return false;
  }

  private applyVoluntaryRestingRecovery(
    actors: Phaser.GameObjects.GameObject[],
    supportStructures: Phaser.GameObjects.GameObject[],
    elapsedSec: number
  ): void {
    if (supportStructures.length === 0) return;
    const simNow = getSimulationNow(this.scene);

    for (const actor of actors) {
      if (!isGameObjectActiveInActiveScene(actor)) continue;
      const health = getActorComponent(actor, HealthComponent);
      if (!health || !health.alive) continue;
      if (health.healthDefinition.physicalState === ActorPhysicalType.Structural) continue;
      if (health.healthComponentData.health >= health.healthDefinition.maxHealth) continue;

      const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
      if (owner === undefined) continue;
      const factionType = this.getActorFaction(actor);
      if (factionType === undefined) continue;

      const isIdle = this.isUnitIdleAndOutOfCombat(actor, health, simNow);
      if (!isIdle) continue;

      const nearSupport = supportStructures.some((structure) => {
        const structureOwner = getActorComponent(structure, OwnerComponent)?.getOwner();
        const isFriendlyOrCampfire = structureOwner === owner || structure.name === ObjectNames.GoblinFire;
        if (!isFriendlyOrCampfire) return false;
        const dist = DistanceHelper.getTileDistanceBetweenGameObjects(actor, structure);
        return dist !== null && dist <= DAY_NIGHT_RESTING_SUPPORT_RADIUS_TILES;
      });

      const healPerSec = computeRestingHealPerSecond({
        phase: this.phase,
        factionType,
        asymmetryProfile: this.asymmetryProfile,
        nearSupportStructure: nearSupport,
        isIdle
      });
      if (healPerSec > 0) {
        health.heal(healPerSec * elapsedSec);
      }
    }
  }

  private isUnitIdleAndOutOfCombat(
    actor: Phaser.GameObjects.GameObject,
    health: HealthComponent,
    simNow: number
  ): boolean {
    const pawnAi = getActorComponent(actor, PawnAiController);
    if (pawnAi?.blackboard.getCurrentOrder()) return false;
    if (health.latestDamage && simNow - health.latestDamage.sceneTime < DayNightCycleService.OutOfCombatRestWindowMs) {
      return false;
    }
    return true;
  }

  private playPhaseTransitionAudio(_previous: ProbableWaffleDayNightPhase, next: ProbableWaffleDayNightPhase): void {
    const audioService = this.tryGetSceneService(AudioService);
    if (!audioService) return;

    if (next === "dawn") {
      audioService.playAudioSprite(AudioSprites.ENVIRONMENT, EnvironmentSfx.BIRDS_1, {
        volume: audioService.sfxVolumeNormalized * 0.65
      });
    } else if (next === "dusk") {
      audioService.playAudioSprite(AudioSprites.SKADUWEE_OWL, SkaduweeOwlSfx.SELECTION_1, {
        volume: audioService.sfxVolumeNormalized * 0.65
      });
    }
  }

  private isPlayableFactionOwned(actor: Phaser.GameObjects.GameObject): boolean {
    return this.getActorFaction(actor) !== undefined;
  }

  private getActorFaction(actor: Phaser.GameObjects.GameObject): FactionType | undefined {
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    if (owner === undefined) return undefined;
    const player = this.scene.players?.find((candidate) => candidate.playerNumber === owner);
    return player?.playerController.data.playerDefinition?.factionType;
  }

  private getActorKey(actor: Phaser.GameObjects.GameObject): string {
    return getActorComponent(actor, IdComponent)?.id ?? actor.name;
  }

  private computeNormalizedTime(): number {
    return resolveNormalizedCycleTime(this.elapsedMs, this.durationMs, this.startTimeNormalized, this.mode);
  }

  private formatClockText(normalizedTime: number): string {
    const wrapped = ((normalizedTime % 1) + 1) % 1;
    const totalMinutes = Math.floor(wrapped * 24 * 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private tryGetSceneService<T>(serviceClass: new (...args: any[]) => T): T | undefined {
    try {
      return getSceneService(this.scene, serviceClass);
    } catch {
      return undefined;
    }
  }

  private destroy(): void {
    unregisterDayNightRuntimeHooks(this.scene);
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.wokenActorIds.clear();
    this.cachedLightEmitters = [];
    this.lightEmittersCacheReady = false;
    this.sleepOverlay.destroy();
    this.lightPoolManager.destroy();
  }
}
