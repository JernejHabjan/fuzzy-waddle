import Phaser from "phaser";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import {
  type PlayerScoreData,
  type GameScoreSnapshot,
  type PlayerScoreSnapshot,
  type PlayerStateResources,
  STANDARD_METRICS,
  GameResultStatus,
  type ProbableWafflePlayer,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { getPlayersFromScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { isGameObjectActiveInActiveScene, isSceneActive } from "../../data/game-object-helper";
import { ScenePlayerHelpers } from "../../data/scene-player-helpers";
import { getActorComponent, hasActorComponent } from "../../data/actor-component";
import { ConstructionSiteComponent } from "../../entity/components/construction/construction-site-component";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import type { Subscription } from "rxjs";
import { ProbableWaffleSceneEventName } from "../services/recovery/probable-waffle-scene-events";
import { getSceneService } from "../services/scene-component-helpers";
import { SimulationTickService } from "../services/simulation-tick.service";
import { isActorTrap } from "../../entity/components/building/trap-visibility.helper";

type RawScoreData =
  | Map<PlayerNumber, PlayerScoreData>
  | [PlayerNumber, PlayerScoreData][]
  | PlayerScoreData[]
  | {
      [playerNumber: string]: PlayerScoreData;
    };

/**
 * Tracks player scores throughout the game for the score screen.
 * Runs continuously and collects combat, economy, unit, building, and timeline statistics.
 */
export class ScoreTracker {
  private players: ProbableWafflePlayer[] = [];
  private stopped: boolean = false;
  private readonly updateIntervalTicks = 20; // 1 second at the fixed 20 Hz simulation rate.
  private readonly snapshotIntervalTicks = 100; // 5 seconds at the fixed 20 Hz simulation rate.
  private lastSnapshotTick = -1;
  private resourceSubscription?: Subscription;
  private simulationTickSub?: Subscription;

  constructor(private readonly scene: ProbableWaffleScene) {
    this.initializePlayerScores();
    this.attachEventListeners();

    // Defer SimulationTickService subscription until scene creation finishes registering services and initial actors.
    this.scene.events.once(Phaser.Scenes.Events.POST_UPDATE, this.startTickTracking, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  private attachEventListeners() {
    this.scene.events.on(HealthComponent.KilledEvent, this.onActorKilled, this);
    this.scene.events.on(ProbableWaffleSceneEventName.ScoreDamage, this.onDamage, this);
    this.scene.events.on(ProbableWaffleSceneEventName.ScoreHeal, this.onHeal, this);
    this.scene.events.on(ProbableWaffleSceneEventName.ScoreUnitProduced, this.onUnitProduced, this);
    this.scene.events.on(ProbableWaffleSceneEventName.ScoreBuildingConstructed, this.onBuildingConstructed, this);
    this.scene.events.on(ProbableWaffleSceneEventName.ScoreResourceRefund, this.onResourceRefund, this);
    this.subscribeToResourceEvents();
  }

  private startTickTracking() {
    if (this.stopped) return;
    const simTickService = getSceneService(this.scene, SimulationTickService);
    const currentTick = simTickService?.currentTick ?? 0;

    // Capture initial baseline metrics & snapshot on fresh match start.
    const existingSnapshots = this.scene.baseGameData.gameInstance.gameState?.data.scoreSnapshots;
    if (isSceneActive(this.scene) && (!existingSnapshots || existingSnapshots.length === 0)) {
      this.players = this.getJoinedPlayers();
      this.updateLiveMetrics();
      this.captureSnapshot(currentTick);
    }

    this.simulationTickSub = simTickService?.tick$.subscribe((tick) => {
      if (tick % this.updateIntervalTicks === 0) {
        this.update(tick);
      }
    });
  }

  private getJoinedPlayers(): ProbableWafflePlayer[] {
    return getPlayersFromScene<ProbableWafflePlayer>(this.scene).filter(
      (player) =>
        player.playerNumber !== undefined && player.playerController.data.playerDefinition?.player.joined !== false
    );
  }

  /**
   * Initialize score data for all joined players, preserving restored data on save/load.
   */
  private initializePlayerScores() {
    const gameState = this.scene.baseGameData.gameInstance.gameState;
    const isStartupLoad = this.scene.baseGameData.gameInstance.gameInstanceMetadata.isStartupLoad();
    const existingScoreData = this.getScoreData();
    const joinedPlayers = this.getJoinedPlayers();
    this.players = joinedPlayers;

    if (isStartupLoad && existingScoreData && existingScoreData.size > 0) {
      // Ensure any joined player missing from restored scoreData is present without wiping restored metrics.
      joinedPlayers.forEach((player) => {
        const playerNumber = player.playerNumber;
        if (playerNumber === undefined || existingScoreData.has(playerNumber)) return;
        existingScoreData.set(playerNumber, this.createInitialPlayerScore(player));
      });
      const existingSnapshots = gameState?.data.scoreSnapshots ?? [];
      if (gameState && !gameState.data.scoreSnapshots) {
        gameState.data.scoreSnapshots = [];
      }
      if (existingSnapshots.length > 0) {
        const lastTimestamp = existingSnapshots[existingSnapshots.length - 1]!.timestamp;
        this.lastSnapshotTick = Math.floor(lastTimestamp / SimulationTickService.TICK_INTERVAL_MS);
      }
      return;
    }

    const scoreData = new Map<PlayerNumber, PlayerScoreData>();
    joinedPlayers.forEach((player) => {
      if (player.playerNumber === undefined) return;
      scoreData.set(player.playerNumber, this.createInitialPlayerScore(player));
    });

    if (gameState) {
      gameState.data.scoreData = scoreData;
      gameState.data.scoreSnapshots = [];
    }
  }

  private createInitialPlayerScore(player: ProbableWafflePlayer): PlayerScoreData {
    const playerNumber = player.playerNumber!;
    return {
      playerNumber,
      playerName: player.playerController.data.playerDefinition?.player.playerName || `Player ${playerNumber}`,
      playerType:
        player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.AI ? "AI" : "Human",
      teamNumber: player.playerController.data.playerDefinition?.team,
      factionType: player.factionType?.toString() || "Unknown",
      gameResult: GameResultStatus.Pending,
      eliminated: false,
      finalScore: 0,
      metrics: {},
      userId: player.playerController.data.userId ?? undefined
    };
  }

  /**
   * Main update loop - tracks live metrics
   */
  private update(tick: number) {
    if (!isSceneActive(this.scene)) return;
    if (this.stopped) return;

    this.players = this.getJoinedPlayers();

    this.updateLiveMetrics();
    this.createSnapshotIfNeeded(tick);
  }

  /**
   * Update metrics that change during gameplay
   */
  private updateLiveMetrics() {
    const { actorsByPlayer } = ScenePlayerHelpers.getActorsByPlayer(this.scene);

    this.players.forEach((player) => {
      const playerNumber = player.playerNumber;
      if (playerNumber === undefined) return;

      const actors = actorsByPlayer.get(playerNumber) || [];
      const units = actors.filter((actor) => !this.isBuilding(actor) && !isActorTrap(actor));
      const buildings = actors.filter((actor) => this.isBuilding(actor));

      const currentUnits = units.length;
      const currentBuildings = buildings.length;

      const currentMax = this.getMetric(playerNumber, STANDARD_METRICS.MAX_ARMY_SIZE) || 0;
      if (currentUnits > currentMax) {
        this.setMetric(playerNumber, STANDARD_METRICS.MAX_ARMY_SIZE, currentUnits);
      }

      const currentMaxBuildings = this.getMetric(playerNumber, STANDARD_METRICS.MAX_BUILDING_COUNT) || 0;
      if (currentBuildings > currentMaxBuildings) {
        this.setMetric(playerNumber, STANDARD_METRICS.MAX_BUILDING_COUNT, currentBuildings);
      }

      const resources = player.getResources();
      this.setMetric(playerNumber, STANDARD_METRICS.FINAL_RESOURCES_MINERALS, resources.minerals || 0);
      this.setMetric(playerNumber, STANDARD_METRICS.FINAL_RESOURCES_STONE, resources.stone || 0);
      this.setMetric(playerNumber, STANDARD_METRICS.FINAL_RESOURCES_WOOD, resources.wood || 0);
      this.setMetric(playerNumber, STANDARD_METRICS.FINAL_RESOURCES_FOOD, resources.food || 0);
    });
  }

  /**
   * Create a snapshot for timeline charts when the interval has elapsed.
   */
  private createSnapshotIfNeeded(tick: number) {
    if (this.lastSnapshotTick >= 0 && tick - this.lastSnapshotTick < this.snapshotIntervalTicks) return;
    this.captureSnapshot(tick);
  }

  private captureSnapshot(tick: number) {
    this.lastSnapshotTick = tick;

    const { actorsByPlayer } = ScenePlayerHelpers.getActorsByPlayer(this.scene);
    const playerScores = new Map<PlayerNumber, PlayerScoreSnapshot>();

    this.players.forEach((player) => {
      const playerNumber = player.playerNumber;
      if (playerNumber === undefined) return;

      const actors = actorsByPlayer.get(playerNumber) || [];
      const units = actors.filter((actor) => !this.isBuilding(actor) && !isActorTrap(actor));
      const buildings = actors.filter((actor) => this.isBuilding(actor));
      const resources = player.getResources();

      const armyValue = units.reduce((sum, unit) => {
        const health = getActorComponent(unit, HealthComponent);
        const maxHp = health?.healthDefinition?.maxHealth ?? 100;
        return sum + Math.max(10, Math.round(maxHp / 10));
      }, 0);

      playerScores.set(playerNumber, {
        unitsCount: units.length,
        buildingsCount: buildings.length,
        totalResources:
          (resources.minerals || 0) + (resources.stone || 0) + (resources.wood || 0) + (resources.food || 0),
        armyValue,
        score: this.calculateFinalScore(playerNumber)
      });
    });

    const snapshot: GameScoreSnapshot = {
      timestamp: tick * SimulationTickService.TICK_INTERVAL_MS,
      playerScores
    };

    if (this.scene.baseGameData.gameInstance.gameState) {
      if (!this.scene.baseGameData.gameInstance.gameState.data.scoreSnapshots) {
        this.scene.baseGameData.gameInstance.gameState.data.scoreSnapshots = [];
      }
      this.scene.baseGameData.gameInstance.gameState.data.scoreSnapshots.push(snapshot);
    }
  }

  /**
   * Check if an actor is a building
   */
  private isBuilding(actor: Phaser.GameObjects.GameObject): boolean {
    return !isActorTrap(actor) && hasActorComponent(actor, ConstructionSiteComponent);
  }

  /**
   * Set a metric value for a player
   */
  public setMetric(playerNumber: PlayerNumber, metricKey: string, value: number) {
    if (!this.scene.baseGameData.gameInstance.gameState) return;

    const scoreData = this.getScoreData();
    if (!scoreData) return;

    const playerScore = scoreData.get(playerNumber);
    if (!playerScore) return;

    playerScore.metrics[metricKey] = value;
  }

  /**
   * Get a metric value for a player
   */
  public getMetric(playerNumber: PlayerNumber, metricKey: string): number | undefined {
    if (!this.scene.baseGameData.gameInstance.gameState) return undefined;

    const scoreData = this.getScoreData();
    if (!scoreData) return undefined;

    const playerScore = scoreData.get(playerNumber);
    if (!playerScore) return undefined;

    return playerScore.metrics[metricKey];
  }

  /**
   * Increment a metric value for a player
   */
  public incrementMetric(playerNumber: PlayerNumber, metricKey: string, amount: number = 1) {
    if (!this.scene.baseGameData.gameInstance.gameState) return;

    const scoreData = this.getScoreData();
    if (!scoreData) return;

    const playerScore = scoreData.get(playerNumber);
    if (!playerScore) return;

    const current = playerScore.metrics[metricKey] || 0;
    this.setMetric(playerNumber, metricKey, Math.max(0, current + amount));
  }

  /**
   * Set the game result for a player
   */
  public setPlayerResult(playerNumber: PlayerNumber, result: GameResultStatus) {
    if (!this.scene.baseGameData.gameInstance.gameState) return;

    const scoreData = this.getScoreData();
    if (!scoreData) return;

    const playerScore = scoreData.get(playerNumber);
    if (!playerScore) return;

    playerScore.gameResult = result;
  }

  /**
   * Mark a player as eliminated
   */
  public setPlayerEliminated(playerNumber: PlayerNumber, eliminatedAt: number) {
    if (!this.scene.baseGameData.gameInstance.gameState) return;

    const scoreData = this.getScoreData();
    if (!scoreData) return;

    const playerScore = scoreData.get(playerNumber);
    if (!playerScore) return;

    playerScore.eliminated = true;
    if (playerScore.eliminatedAt === undefined) {
      playerScore.eliminatedAt = eliminatedAt;
    }
  }

  /**
   * Calculate final score based on metrics
   */
  public calculateFinalScore(playerNumber: PlayerNumber): number {
    if (!this.scene.baseGameData.gameInstance.gameState) return 0;

    const scoreData = this.getScoreData();
    const metrics = scoreData?.get(playerNumber)?.metrics;
    if (!metrics) return 0;

    let score = 0;

    // Units: 10 points per unit produced, 15 per kill
    score += (metrics[STANDARD_METRICS.UNITS_PRODUCED] || 0) * 10;
    score += (metrics[STANDARD_METRICS.UNITS_KILLED] || 0) * 15;

    // Buildings: 50 points per building, 75 per enemy building destroyed
    score += (metrics[STANDARD_METRICS.BUILDINGS_CONSTRUCTED] || 0) * 50;
    score += (metrics[STANDARD_METRICS.BUILDINGS_DESTROYED] || 0) * 75;

    // Resources: 1 point per 10 resources collected
    const totalResourcesCollected =
      (metrics[STANDARD_METRICS.RESOURCES_COLLECTED_MINERALS] || 0) +
      (metrics[STANDARD_METRICS.RESOURCES_COLLECTED_STONE] || 0) +
      (metrics[STANDARD_METRICS.RESOURCES_COLLECTED_WOOD] || 0) +
      (metrics[STANDARD_METRICS.RESOURCES_COLLECTED_FOOD] || 0);
    score += Math.floor(totalResourcesCollected / 10);

    // Combat: 1 point per 100 damage dealt or healing done
    score += Math.floor((metrics[STANDARD_METRICS.DAMAGE_DEALT] || 0) / 100);
    score += Math.floor((metrics[STANDARD_METRICS.HEALING_DONE] || 0) / 100);

    return score;
  }

  /**
   * Finalize all scores before going to score screen
   */
  public finalizeScores() {
    if (!this.scene.baseGameData.gameInstance.gameState) return;

    const scoreData = this.getScoreData();
    if (!scoreData) return;

    if (!this.stopped && isSceneActive(this.scene)) {
      this.players = this.getJoinedPlayers();
      this.updateLiveMetrics();
      const currentTick = getSceneService(this.scene, SimulationTickService)?.currentTick ?? 0;
      if (currentTick > this.lastSnapshotTick) {
        this.captureSnapshot(currentTick);
      }
    }

    scoreData.forEach((playerScore, playerNumber) => {
      for (const [key, value] of Object.entries(playerScore.metrics)) {
        if (typeof value === "number") {
          playerScore.metrics[key] = Math.round(value);
        }
      }
      playerScore.finalScore = this.calculateFinalScore(playerNumber);
    });
  }

  /**
   * Stop tracking
   */
  public stop() {
    this.stopped = true;
  }

  /**
   * Listen for resource.added and resource.removed events on the communicator to track all players
   */
  private subscribeToResourceEvents() {
    const communicator = this.scene.baseGameData.communicator;
    this.resourceSubscription = communicator.playerChanged?.on.subscribe((event) => {
      if (this.stopped) return;
      const playerNumber = event.data.playerNumber;
      const resources = event.data.playerStateData?.resources;
      if (playerNumber === undefined || !resources) return;

      if (event.property === "resource.added") {
        if (resources.minerals)
          this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_MINERALS, resources.minerals);
        if (resources.stone)
          this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_STONE, resources.stone);
        if (resources.wood)
          this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_WOOD, resources.wood);
        if (resources.food)
          this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_FOOD, resources.food);
      } else if (event.property === "resource.removed") {
        if (resources.minerals)
          this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_MINERALS, resources.minerals);
        if (resources.stone)
          this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_STONE, resources.stone);
        if (resources.wood) this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_WOOD, resources.wood);
        if (resources.food) this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_FOOD, resources.food);
      }
    });
  }

  private onResourceRefund(playerNumber: PlayerNumber, resources?: Partial<PlayerStateResources>) {
    if (this.stopped || playerNumber === undefined || !resources) return;
    if (resources.minerals) {
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_MINERALS, -resources.minerals);
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_MINERALS, -resources.minerals);
    }
    if (resources.stone) {
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_STONE, -resources.stone);
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_STONE, -resources.stone);
    }
    if (resources.wood) {
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_WOOD, -resources.wood);
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_WOOD, -resources.wood);
    }
    if (resources.food) {
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_COLLECTED_FOOD, -resources.food);
      this.incrementMetric(playerNumber, STANDARD_METRICS.RESOURCES_SPENT_FOOD, -resources.food);
    }
  }

  private onActorKilled(gameObject: Phaser.GameObjects.GameObject) {
    if (this.stopped) return;
    if (!isGameObjectActiveInActiveScene(gameObject)) return;
    if (isActorTrap(gameObject)) return;
    const isBuilding = this.isBuilding(gameObject);
    const victimOwner = getActorComponent(gameObject, OwnerComponent)?.getOwner();
    const hc = getActorComponent(gameObject, HealthComponent);
    const attackerOwner = hc?.latestDamage?.damageInitiator
      ? getActorComponent(hc.latestDamage.damageInitiator, OwnerComponent)?.getOwner()
      : undefined;

    if (victimOwner !== undefined) {
      this.incrementMetric(victimOwner, isBuilding ? STANDARD_METRICS.BUILDINGS_LOST : STANDARD_METRICS.UNITS_LOST);
    }
    if (attackerOwner !== undefined && attackerOwner !== victimOwner) {
      this.incrementMetric(
        attackerOwner,
        isBuilding ? STANDARD_METRICS.BUILDINGS_DESTROYED : STANDARD_METRICS.UNITS_KILLED
      );
    }
  }

  private onDamage(
    gameObject: Phaser.GameObjects.GameObject,
    damage: number,
    damageInitiator?: Phaser.GameObjects.GameObject,
    appliedDamage?: number
  ) {
    if (this.stopped) return;
    const effectiveDamage = typeof appliedDamage === "number" ? appliedDamage : damage;
    if (effectiveDamage <= 0) return;

    const victimOwner = getActorComponent(gameObject, OwnerComponent)?.getOwner();
    if (victimOwner !== undefined) {
      this.incrementMetric(victimOwner, STANDARD_METRICS.DAMAGE_RECEIVED, effectiveDamage);
    }
    if (damageInitiator) {
      const attackerOwner = getActorComponent(damageInitiator, OwnerComponent)?.getOwner();
      if (attackerOwner !== undefined && attackerOwner !== victimOwner) {
        this.incrementMetric(attackerOwner, STANDARD_METRICS.DAMAGE_DEALT, effectiveDamage);
      }
    }
  }

  private onHeal(
    gameObject: Phaser.GameObjects.GameObject,
    appliedHeal: number,
    healInitiator?: Phaser.GameObjects.GameObject
  ) {
    if (this.stopped) return;
    if (appliedHeal <= 0) return;

    const healerOwner = healInitiator
      ? getActorComponent(healInitiator, OwnerComponent)?.getOwner()
      : getActorComponent(gameObject, OwnerComponent)?.getOwner();
    if (healerOwner !== undefined) {
      this.incrementMetric(healerOwner, STANDARD_METRICS.HEALING_DONE, appliedHeal);
    }
  }

  private onUnitProduced(playerNumber: PlayerNumber) {
    if (this.stopped) return;
    if (playerNumber !== undefined) {
      this.incrementMetric(playerNumber, STANDARD_METRICS.UNITS_PRODUCED);
    }
  }

  private onBuildingConstructed(gameObject: Phaser.GameObjects.GameObject) {
    if (this.stopped) return;
    if (isActorTrap(gameObject)) return;
    const owner = getActorComponent(gameObject, OwnerComponent)?.getOwner();
    if (owner !== undefined) {
      this.incrementMetric(owner, STANDARD_METRICS.BUILDINGS_CONSTRUCTED);
    }
  }

  private getScoreData(): Map<PlayerNumber, PlayerScoreData> | undefined {
    const gameState = this.scene.baseGameData.gameInstance.gameState;
    if (!gameState) return undefined;

    const rawScoreData = gameState.data.scoreData as RawScoreData | undefined;
    if (!rawScoreData) return undefined;
    if (rawScoreData instanceof Map) {
      return rawScoreData;
    }

    const normalized = new Map<PlayerNumber, PlayerScoreData>();
    if (Array.isArray(rawScoreData)) {
      rawScoreData.forEach((entry) => {
        if (this.isScoreTuple(entry)) {
          const [playerNumber, playerScore] = entry;
          normalized.set(playerNumber, playerScore);
          return;
        }

        if (this.isPlayerScoreData(entry)) {
          normalized.set(entry.playerNumber, entry);
        }
      });
    } else {
      Object.entries(rawScoreData).forEach(([playerNumber, playerScore]) => {
        if (this.isPlayerScoreData(playerScore)) {
          normalized.set(Number(playerNumber), playerScore);
        }
      });
    }

    gameState.data.scoreData = normalized;
    return normalized;
  }

  private isScoreTuple(
    entry: PlayerScoreData | [PlayerNumber, PlayerScoreData]
  ): entry is [PlayerNumber, PlayerScoreData] {
    return Array.isArray(entry) && typeof entry[0] === "number" && this.isPlayerScoreData(entry[1]);
  }

  private isPlayerScoreData(
    entry: PlayerScoreData | [PlayerNumber, PlayerScoreData] | undefined
  ): entry is PlayerScoreData {
    return !!entry && !Array.isArray(entry) && typeof entry.playerNumber === "number";
  }

  /**
   * Cleanup
   */
  private destroy() {
    this.simulationTickSub?.unsubscribe();
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.startTickTracking, this);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(HealthComponent.KilledEvent, this.onActorKilled, this);
    this.scene.events.off(ProbableWaffleSceneEventName.ScoreDamage, this.onDamage, this);
    this.scene.events.off(ProbableWaffleSceneEventName.ScoreHeal, this.onHeal, this);
    this.scene.events.off(ProbableWaffleSceneEventName.ScoreUnitProduced, this.onUnitProduced, this);
    this.scene.events.off(ProbableWaffleSceneEventName.ScoreBuildingConstructed, this.onBuildingConstructed, this);
    this.scene.events.off(ProbableWaffleSceneEventName.ScoreResourceRefund, this.onResourceRefund, this);
    this.resourceSubscription?.unsubscribe();
    this.stopped = true;
  }
}
