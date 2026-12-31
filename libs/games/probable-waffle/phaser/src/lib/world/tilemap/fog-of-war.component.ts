import { Subscription } from "rxjs";
import { ReplayFogHistory } from "./fog-of-war/replay-fog-history";
import { arePlayersAllied } from "../../data/player-relation";
import { SimulationTickService } from "../services/simulation-tick.service";
import { FogOfWarGraphics } from "./fog-of-war/fog-of-war-graphics";
import { FogOfWarViewport } from "./fog-of-war/fog-of-war-viewport";
import { FogScenery, type FogShade } from "./fog-of-war/fog-scenery";
import Phaser from "phaser";
import { NavigationService } from "../services/navigation.service";
import { VisionComponent } from "../../entity/components/vision-component";
import { getActorComponent } from "../../data/actor-component";
import { emitEventSelection, getCurrentPlayerNumber, getPlayer, getPlayers } from "../../data/scene-data";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import {
  getGameObjectVisibility,
  getGameObjectCurrentTile,
  isGameObjectActiveInActiveScene,
  onSceneInitialized
} from "../../data/game-object-helper";
import { getTileCoordsUnderObject } from "../../library/tile-under-object";
import { isAnyActorBaseTileVisible } from "./fog-of-war-visibility";
import { ResourceSourceComponent } from "../../entity/components/resource/resource-source-component";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { getSceneService } from "../services/scene-component-helpers";
import { ActorIndexSystem } from "../services/ActorIndexSystem";
import { ContainableComponent } from "../../entity/components/building/containable-component";
import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleTerrainVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { OwnerComponent } from "../../entity/components/owner-component";
import { SelectableComponent } from "../../entity/components/selectable-component";
import {
  isActorArmedGroundTrap,
  isActorConcealedFromPlayer,
  TRAP_VISIBILITY_CHANGED_EVENT
} from "../../entity/components/building/trap-visibility.helper";
import {
  ProjectileFiredSceneEvent,
  type ProjectileFiredSceneEventPayload
} from "../../entity/components/combat/projectile-fired.scene-event";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { GameEventEmitter as EventEmitter } from "@fuzzy-waddle/platform-game-host";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { FogTilesVisibilityChangedEvent } from "./fog-of-war/fog-tiles-visibility-changed-event";
import type { FogActorVisibilityChangedEvent } from "./fog-of-war/fog-actor-visibility-changed-event";
import { getFlatViewAdapter } from "../services/flat-view/flat-view-owner";
/**
 * Defines the game object alias used by this module. Keep values in this named domain so linked APIs and
 * storage boundaries do not drift into an unconstrained primitive.
 */
type GameObject = Phaser.GameObjects.GameObject;

/**
 * Defines the closed fog of war mode classification. Use an explicit member rather than a free-form string so
 * branching, persistence, and diagnostics share the same vocabulary.
 */
export enum FogOfWarMode {
  /**
   * Selects the `FULL_EXPLORATION` case of {@link FogOfWarMode}. Use this explicit member when the surrounding
   * flow requires this distinct policy or state; never substitute a free-form string.
   */
  FULL_EXPLORATION = "fullExploration",
  /**
   * Selects the `PRE_EXPLORED` case of {@link FogOfWarMode}. Use this explicit member when the surrounding flow
   * requires this distinct policy or state; never substitute a free-form string.
   */
  PRE_EXPLORED = "preExplored",
  /**
   * Selects the `ALL_VISIBLE` case of {@link FogOfWarMode}. Use this explicit member when the surrounding flow
   * requires this distinct policy or state; never substitute a free-form string.
   */
  ALL_VISIBLE = "allVisible"
}

/** Reasons that can temporarily reveal an actor without changing simulation or persistence state. */
export enum TemporaryActorVisibilityReason {
  /** Reveals an unseen attacker after it creates a projectile targeting the current player's actor. */
  ProjectileFiredAtCurrentPlayer = "projectile-fired-at-current-player"
}

/** Local presentation policy for temporary actor reveal triggers. */
export const temporaryActorVisibilityPolicy = {
  projectileFiredAtCurrentPlayer: {
    enabled: true,
    durationMs: 1500
  }
} as const;

export class FogOfWarComponent {
  /** Emitted when in-bounds map tile visibility changes or fog mode/reset requires a full tile refresh. */
  readonly tilesVisibilityChanged = new EventEmitter<FogTilesVisibilityChangedEvent>();
  /** Emitted when an actor's effective local fog-of-war visibility flips. */
  readonly actorVisibilityChanged = new EventEmitter<FogActorVisibilityChangedEvent>();

  private fowMode: FogOfWarMode = FogOfWarMode.PRE_EXPLORED;
  private readonly fowLayer: Phaser.GameObjects.Graphics;
  private readonly renderViewport: FogOfWarViewport;
  private readonly sceneryFog = new FogScenery();
  private exploredTiles: Set<number> = new Set();
  private visibleTiles: Set<number> = new Set();
  private readonly tileWidth: number;
  private readonly tileHeight: number;
  private readonly gridWidth: number;
  private readonly gridHeight: number;
  private readonly startX: number;
  private readonly startY: number;
  private readonly margin: number = 40; // Margin for the fog of war grid

  // Track actors with ID components for visibility management
  private playerActors: Map<string, GameObject> = new Map();
  private readonly actorFowVisibility = new WeakMap<GameObject, boolean>();
  private readonly replaySubscriptions = new Subscription();
  private replayVision?: ReplayFogHistory;
  private get replayViewerPlayer(): number | undefined {
    return this.replayVision
      ? (this.scene as ProbableWaffleScene).baseGameData.replayPerspectivePlayerNumber
      : undefined;
  }

  // Cache for tile world positions to avoid repeated coordinate transformations
  private tileWorldPosCache: Map<number, { x: number; y: number }> = new Map();

  // Cache for vision tiles per object - key: "tileX,tileY:radius", value: packed tileKey array
  private visionTilesCache: Map<string, readonly number[]> = new Map();

  private needsFullActorScan: boolean = true; // Force full scan on first update
  private sceneryFogNeedsFullRefresh = true;
  private sceneryTileCache = new WeakMap<GameObject, Vector2Simple | null>();
  private readonly mapScenery: WeakSet<GameObject>;
  private readonly sceneryMovementSubscription: Subscription;
  private lastThrottledUpdateAtMs = -Infinity;
  private lastVisionSignature = "";

  // Track which tiles need to be redrawn (dirty tiles)
  private dirtyTiles: Set<number> = new Set();
  private previousVisibleTiles: Set<number> = new Set();
  private previousExploredTiles: Set<number> = new Set();

  private actorIndex!: ActorIndexSystem;

  /** Active local reveal expiry timers, grouped by actor identity and independent reveal reason. */
  private readonly temporaryVisibilityTimers = new Map<
    string,
    Map<TemporaryActorVisibilityReason, Phaser.Time.TimerEvent>
  >();

  // Colors for different FOW states
  private readonly COLOR_UNEXPLORED = 0x333333;
  private readonly COLOR_EXPLORED = 0x777777;
  private readonly ALPHA_UNEXPLORED_PE_EXPLORED_MODE = 0.7;
  private readonly ALPHA_UNEXPLORED_FULL_EXPLORATION_MODE = 1;
  private readonly ALPHA_EXPLORED = 0.5;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tilemap: Phaser.Tilemaps.Tilemap,
    private readonly mapObjects: readonly GameObject[]
  ) {
    this.mapScenery = new WeakSet(mapObjects);
    this.tileWidth = this.tilemap.tileWidth;
    this.tileHeight = this.tilemap.tileHeight;
    this.startX = -this.margin;
    this.startY = -this.margin;
    // Store the end coordinates for clarity
    this.gridWidth = this.tilemap.width + this.margin * 2;
    this.gridHeight = this.tilemap.height + this.margin * 2;

    // Create graphics layer for fog of war
    this.renderViewport = new FogOfWarViewport(this.tileWidth, this.tileHeight);
    this.fowLayer = this.scene.add.existing(new FogOfWarGraphics(scene, (camera) => this.refreshFogForCamera(camera)));

    // Pre-cache all tile world positions to avoid repeated coordinate transformations
    this.precacheTileWorldPositions();

    // Initialize actor tracking
    this.actorIndex = getSceneService(this.scene, ActorIndexSystem)!;
    this.sceneryMovementSubscription = this.actorIndex.actorMoved.subscribe(({ actor }) =>
      this.onSceneryActorMoved(actor)
    );
    this.scanForPlayerActors();
    const currentPlayerNumber = this.isSpectator ? undefined : getCurrentPlayerNumber(this.scene);
    const fogPolicy =
      currentPlayerNumber === undefined
        ? undefined
        : getPlayer(this.scene, currentPlayerNumber)?.playerController.data.playerDefinition?.campaignFogPolicy;
    if (fogPolicy === "revealed" || fogPolicy === "omniscient-ai") this.fowMode = FogOfWarMode.ALL_VISIBLE;
    if (!fogPolicy) {
      const matchVisibility = (this.scene as ProbableWaffleScene).baseGameData.gameInstance.gameMode?.data
        .terrainVisibility;
      this.fowMode =
        matchVisibility === ProbableWaffleTerrainVisibility.HideTerrain
          ? FogOfWarMode.FULL_EXPLORATION
          : matchVisibility === ProbableWaffleTerrainVisibility.AlwaysVisible
            ? FogOfWarMode.ALL_VISIBLE
            : FogOfWarMode.PRE_EXPLORED;
    }

    this.bindReplayVision(this.scene as ProbableWaffleScene);

    // Subscribe to navigation updates
    this.scene.events.on(
      NavigationService.UpdateNavigationEvent,
      this.throttleUpdateFogOfWarFrameNonDeterministic,
      this
    ); // Navigation changes do not include actor XY movement or ownership and killed-state changes.
    // Keep this throttled frame update so visibility follows all actor state changes, not only navigation rebuilds.
    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.throttleUpdateFogOfWarFrameNonDeterministic, this);
    this.scene.events.on(ProjectileFiredSceneEvent, this.onProjectileFired, this);
    this.scene.events.on(TRAP_VISIBILITY_CHANGED_EVENT, this.onTrapVisibilityChanged, this);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.once(Phaser.Scenes.Events.DESTROY, this.destroy, this);

    // Initial draw of fog
    this.drawInitialFog();
  }

  /**
   * Pre-cache tile world positions to avoid repeated tileToWorldXY calls
   */
  private precacheTileWorldPositions(): void {
    const endX = this.startX + this.gridWidth;
    const endY = this.startY + this.gridHeight;
    for (let y = this.startY; y < endY; y++) {
      for (let x = this.startX; x < endX; x++) {
        const tileKey = this.getTileKey(x, y);
        const worldPos = this.tilemap.tileToWorldXY(x, y);
        if (worldPos) {
          this.tileWorldPosCache.set(tileKey, { x: worldPos.x, y: worldPos.y });
        }
      }
    }
  }

  /**
   * Convert tile coordinates to a numeric key for efficient Set/Map operations
   * Using numeric keys is faster than string concatenation
   * Accounts for negative starting coordinates by offsetting to 0-based indexing
   */
  private getTileKey(x: number, y: number): number {
    const normalizedX = x - this.startX;
    const normalizedY = y - this.startY;
    return normalizedY * this.gridWidth + normalizedX;
  }

  private scanForPlayerActors(): void {
    // Use indexed id-actors instead of scanning all children
    this.playerActors.clear();
    const list = this.actorIndex.getAllIdActors();
    list.forEach(this.registerActors, this);
    this.needsFullActorScan = false;
  }

  /**
   * Smart actor scanning - only rescans when necessary (dirty tracking)
   * Much more efficient than full scan every frame
   */
  private updatePlayerActorsIfNeeded(): void {
    // Full scan needed on first update or when explicitly marked dirty
    if (this.needsFullActorScan) {
      this.scanForPlayerActors();
      return;
    }

    // Otherwise, only check for new/removed actors (much cheaper)
    const currentActors = this.actorIndex.getAllIdActors();
    const currentActorIds = new Set<string>();

    // Quick pass: identify new actors
    for (const actor of currentActors) {
      const idComponent = getActorComponent(actor, IdComponent);
      const resourceSourceComponent = getActorComponent(actor, ResourceSourceComponent);

      if (idComponent && !resourceSourceComponent) {
        const id = idComponent.id;
        if (!id) continue;

        currentActorIds.add(id);

        if (!this.playerActors.has(id)) {
          this.playerActors.set(id, actor);
        }
      }
    }

    // Remove actors that no longer exist
    for (const [id, actor] of this.playerActors) {
      if (!currentActorIds.has(id) || !isGameObjectActiveInActiveScene(actor)) {
        this.playerActors.delete(id);
        this.clearTemporaryActorVisibility(id);
      }
    }
  }

  /**
   * Forces vision recalculation on the next fog-of-war update.
   */
  public markAllActorsDirty(): void {
    this.lastVisionSignature = "";
  }

  /**
   * Forces a full actor rescan on next update
   */
  public markNeedsFullScan(): void {
    this.needsFullActorScan = true;
  }

  /** Rebind same-ID replacements and apply local visibility before the next render. */
  public refreshAfterSnapshot(): void {
    this.visionTilesCache.clear();
    this.sceneryTileCache = new WeakMap();
    this.sceneryFogNeedsFullRefresh = true;
    this.lastVisionSignature = "";
    this.markNeedsFullScan();
    this.updateFogOfWar();
  }

  private registerActors(obj: GameObject): void {
    const idComponent = getActorComponent(obj, IdComponent);
    const resourceSourceComponent = getActorComponent(obj, ResourceSourceComponent);

    if (idComponent && !resourceSourceComponent) {
      const id = idComponent.id;
      if (id && !this.playerActors.has(id)) {
        this.playerActors.set(id, obj);
      }
    }
  }

  public setMode(mode: FogOfWarMode): void {
    const modeChanged = this.fowMode !== mode;
    this.fowMode = mode;
    if (modeChanged) {
      this.sceneryFogNeedsFullRefresh = true;
      this.lastVisionSignature = "";
    }
    this.updateFogOfWar();
    this.redrawFogOfWar(true);
    if (modeChanged) {
      this.tilesVisibilityChanged?.emit({ fullRefresh: true, tiles: [] });
    }
  }

  public getMode(): FogOfWarMode {
    return this.fowMode;
  }

  /**
   * Temporarily reveals an actor for a named local presentation reason. Repeating the same request replaces its
   * timer, extending the reveal without accumulating callbacks; expiry immediately re-applies normal fog rules.
   */
  public requestTemporaryActorVisibility(
    actor: GameObject,
    reason: TemporaryActorVisibilityReason,
    durationMs: number
  ): void {
    const actorId = getActorComponent(actor, IdComponent)?.id;
    if (!actorId || durationMs <= 0 || !isGameObjectActiveInActiveScene(actor)) return;

    const timersByReason = this.temporaryVisibilityTimers.get(actorId) ?? new Map();
    timersByReason.get(reason)?.remove(false);
    this.temporaryVisibilityTimers.set(actorId, timersByReason);
    const timer = this.scene.time.delayedCall(durationMs, () => {
      const activeTimers = this.temporaryVisibilityTimers.get(actorId);
      if (!activeTimers || activeTimers.get(reason) !== timer) return;
      activeTimers.delete(reason);
      if (activeTimers.size === 0) this.temporaryVisibilityTimers.delete(actorId);
      this.refreshActorVisibility(actor);
    });
    timersByReason.set(reason, timer);
    this.refreshActorVisibility(actor);
  }

  private drawInitialFog(): void {
    this.redrawFogOfWar(true);
  }

  private readonly throttleUpdateFogOfWarFrameNonDeterministic = (): void => {
    const now =
      typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
    const simScale = getSceneService(this.scene, SimulationTickService)?.getSimulationTimeScale() ?? 1;
    const minIntervalMs = simScale >= 10 ? 250 : 100;
    if (now - this.lastThrottledUpdateAtMs < minIntervalMs) return;
    this.lastThrottledUpdateAtMs = now;
    this.updateFogOfWar();
  };

  /**
   * Recomputes fog visibility from current actor ownership, sight, terrain, and campaign policy.
   * It updates only local rendering/projection state and keeps campaign-specific fog overrides explicit so skirmish behavior is unchanged.
   */
  public updateFogOfWar(): void {
    // Smart actor scanning - only rescans when needed (new/removed actors)
    this.updatePlayerActorsIfNeeded();

    if (this.replayVision) {
      this.previousVisibleTiles = new Set(this.visibleTiles);
      this.previousExploredTiles = new Set(this.exploredTiles);
      this.dirtyTiles.clear();
      const vision = this.replayVision.project(this.getReplayTeamPlayers());
      this.visibleTiles = vision.visible;
      this.exploredTiles = vision.explored;
      this.calculateDirtyTiles(true);
    } else {
      // Collect active vision sources once and skip the expensive tile-set rebuild
      // when no owned/allied vision source changed tile position or sight range.
      const visionSources: Array<{ x: number; y: number; radius: number }> = [];
      let signature = "";
      for (const number of this.getVisionPlayerNumbers()) {
        for (const actor of this.actorIndex?.getOwnedActors(number) ?? []) {
          if (getActorComponent(actor, HealthComponent)?.killed) continue;
          const radius = getActorComponent(actor, VisionComponent)?.range ?? 0;
          if (radius <= 0) continue;
          const position = getGameObjectCurrentTile(actor);
          if (!position) continue;
          visionSources.push({ x: position.x, y: position.y, radius });
          signature += `${position.x},${position.y},${radius};`;
        }
      }

      if (signature === this.lastVisionSignature && !this.sceneryFogNeedsFullRefresh && this.visibleTiles.size > 0) {
        this.dirtyTiles.clear();
        // Vision tiles are unchanged; only refresh actor visibility (e.g., moving enemies).
        this.updateActorsVisibility();
        return;
      }
      this.lastVisionSignature = signature;

      this.previousVisibleTiles = new Set(this.visibleTiles);
      this.dirtyTiles.clear();
      this.visibleTiles.clear();

      for (let s = 0; s < visionSources.length; s++) {
        const src = visionSources[s]!;
        const footprint = this.getVisionFootprint(src.x, src.y, src.radius);
        for (let i = 0; i < footprint.length; i++) {
          const tile = footprint[i]!;
          this.visibleTiles.add(tile);
          if (!this.exploredTiles.has(tile)) {
            this.exploredTiles.add(tile);
            this.dirtyTiles.add(tile);
          }
        }
      }
      this.calculateDirtyTiles(false);
    }

    const changedMapTiles = this.collectDirtyMapTiles();

    // Update actor visibility based on fog of war
    this.updateActorsVisibility();
    if (this.sceneryFogNeedsFullRefresh || this.dirtyTiles.size > 0) {
      this.updateSceneryFog();
      this.sceneryFogNeedsFullRefresh = false;
    }

    // Redraw only changed fog-of-war tiles
    this.redrawFogOfWar();

    if (changedMapTiles.length > 0) {
      this.tilesVisibilityChanged?.emit({ fullRefresh: false, tiles: changedMapTiles });
    }
  }

  private bindReplayVision(scene: ProbableWaffleScene): void {
    if (scene.baseGameData.gameInstance.gameInstanceMetadata?.data.type !== ProbableWaffleGameInstanceType.Replay) {
      return;
    }
    const clock = getSceneService(scene, SimulationTickService);
    if (!clock) return;
    const history = new ReplayFogHistory();
    this.replayVision = history;
    const players = scene.players.flatMap((player) => (player.playerNumber === undefined ? [] : [player.playerNumber]));
    const requestedPlayer = scene.baseGameData.replayViewer?.playerNumber;
    scene.baseGameData.replayPerspectivePlayerNumber =
      requestedPlayer !== undefined && players.includes(requestedPlayer) ? requestedPlayer : undefined;
    const capture = () => history.capture(new Map(players.map((number) => [number, this.collectPlayerVision(number)])));

    const initial = onSceneInitialized(
      scene,
      () => {
        capture();
        this.updateFogOfWar();
      },
      this
    );
    this.replaySubscriptions.add(initial);
    // Sampling the fixed clock preserves exploration during accelerated seeks and for inactive perspectives.
    this.replaySubscriptions.add(clock.completedTick$.subscribe(capture));
    this.replaySubscriptions.add(
      scene.communicator.allScenes.subscribe((event) => {
        if (event.name !== "replay.vision") return;
        const number = event.data.playerNumber;
        if (number === this.replayViewerPlayer || (number !== undefined && !players.includes(number))) return;
        scene.baseGameData.replayPerspectivePlayerNumber = number;
        this.temporaryVisibilityTimers.forEach((_, id) => this.clearTemporaryActorVisibility(id));
        emitEventSelection(scene, "selection.cleared");
        this.sceneryFogNeedsFullRefresh = true;
        this.updateFogOfWar();
        this.redrawFogOfWar(true);
        this.tilesVisibilityChanged.emit({ fullRefresh: true, tiles: [] });
      })
    );
  }

  private collectPlayerVision(playerNumber: number): Set<number> {
    const visible = new Set<number>();
    for (const actor of this.actorIndex?.getOwnedActors(playerNumber) ?? []) {
      if (getActorComponent(actor, HealthComponent)?.killed) continue;
      const radius = getActorComponent(actor, VisionComponent)?.range ?? 0;
      if (radius <= 0) continue;
      const position = getGameObjectCurrentTile(actor);
      if (!position) continue;
      const footprint = this.getVisionFootprint(position.x, position.y, radius);
      for (let i = 0; i < footprint.length; i++) visible.add(footprint[i]!);
    }
    return visible;
  }

  /** All actors on the same tile with the same sight range share the geometry cache entry. */
  private getVisionFootprint(tileX: number, tileY: number, radius: number): readonly number[] {
    const key = `${tileX},${tileY}:${radius}`;
    const cached = this.visionTilesCache.get(key);
    if (cached) return cached;
    const tiles: number[] = [];
    const radiusSquared = radius * radius;
    const endX = this.startX + this.gridWidth;
    const endY = this.startY + this.gridHeight;
    for (let x = Math.max(this.startX, tileX - radius); x <= tileX + radius && x < endX; x++) {
      for (let y = Math.max(this.startY, tileY - radius); y <= tileY + radius && y < endY; y++) {
        if ((x - tileX) ** 2 + (y - tileY) ** 2 <= radiusSquared) tiles.push(this.getTileKey(x, y));
      }
    }
    this.visionTilesCache.set(key, tiles);
    if (this.visionTilesCache.size > 500) {
      Array.from(this.visionTilesCache.keys())
        .slice(0, 100)
        .forEach((expired) => this.visionTilesCache.delete(expired));
    }
    return tiles;
  }

  private getReplayTeamPlayers(): number[] {
    const viewer = this.replayViewerPlayer;
    if (viewer === undefined) return [];
    return getPlayers(this.scene).flatMap(({ playerNumber }) =>
      playerNumber !== undefined && arePlayersAllied(this.scene, viewer, playerNumber) ? [playerNumber] : []
    );
  }

  /** Whether the replay has an active player perspective and should restrict markers to effective visibility. */
  get hasReplayPerspective(): boolean {
    return this.replayViewerPlayer !== undefined;
  }

  getActorReplayVisibility(actor: GameObject): boolean | undefined {
    return this.actorFowVisibility.get(actor);
  }

  /** Decodes dirty fog tile keys into in-bounds tile coordinates for reactive HUD/minimap consumers. */
  private collectDirtyMapTiles(): Vector2Simple[] {
    if (!this.dirtyTiles || this.dirtyTiles.size === 0 || !this.tilemap) return [];
    const tiles: Vector2Simple[] = [];
    const mapWidth = this.tilemap.width;
    const mapHeight = this.tilemap.height;
    this.dirtyTiles.forEach((tileKey) => {
      const normalizedY = Math.floor(tileKey / this.gridWidth);
      const normalizedX = tileKey - normalizedY * this.gridWidth;
      const x = normalizedX + this.startX;
      const y = normalizedY + this.startY;
      if (x >= 0 && y >= 0 && x < mapWidth && y < mapHeight) {
        tiles.push({ x, y });
      }
    });
    return tiles;
  }

  /**
   * Calculate which tiles need to be redrawn based on visibility changes
   */
  private calculateDirtyTiles(diffExplored = true): void {
    // Find tiles that changed visibility state
    for (const tileKey of this.visibleTiles) {
      if (!this.previousVisibleTiles.has(tileKey)) {
        this.dirtyTiles.add(tileKey);
      }
    }

    for (const tileKey of this.previousVisibleTiles) {
      if (!this.visibleTiles.has(tileKey)) {
        this.dirtyTiles.add(tileKey);
      }
    }

    if (diffExplored) {
      // Find tiles that changed explored state (needed when replay swaps explored sets)
      for (const tileKey of this.exploredTiles) {
        if (!this.previousExploredTiles.has(tileKey)) {
          this.dirtyTiles.add(tileKey);
        }
      }
    }
  }

  /**
   * Updates actor visibility from logical base-footprint tiles and active local temporary-reveal reasons.
   * Rendered bounds and sprite altitude are deliberately excluded so tall and wide actors obey the same tile rule.
   */
  private updateActorsVisibility(): void {
    this.playerActors.forEach((actor, id) => {
      // Skip if actor is no longer valid
      if (!isGameObjectActiveInActiveScene(actor)) {
        this.playerActors.delete(id);
        this.clearTemporaryActorVisibility(id);
        return;
      }

      if (this.isSpectator || this.fowMode === FogOfWarMode.ALL_VISIBLE) {
        this.setActorVisibleByFow(actor, true);
        return;
      }

      this.refreshActorVisibility(actor, id);
    });
  }

  /** Applies ordinary footprint visibility and any still-active local reveal reason to one actor. */
  public refreshActorVisibility(actor: GameObject, knownActorId?: string): void {
    const actorId = knownActorId ?? getActorComponent(actor, IdComponent)?.id;
    if (!actorId || !isGameObjectActiveInActiveScene(actor)) return;
    const isVisible =
      this.isSpectator ||
      this.fowMode === FogOfWarMode.ALL_VISIBLE ||
      this.isActorBaseVisible(actor) ||
      (this.temporaryVisibilityTimers.get(actorId)?.size ?? 0) > 0;
    this.setActorVisibleByFow(actor, isVisible);
  }

  /** Immediately refreshes visibility when a trap arms or springs without waiting for throttled frame ticks. */
  private onTrapVisibilityChanged(actor: GameObject): void {
    if (!isGameObjectActiveInActiveScene(actor)) return;
    if (this.isSpectator || this.fowMode === FogOfWarMode.ALL_VISIBLE) {
      this.setActorVisibleByFow(actor, true);
      return;
    }
    this.refreshActorVisibility(actor);
  }

  /** Returns whether at least one logical base tile currently belongs to the visible-tile set. */
  private isActorBaseVisible(actor: GameObject): boolean {
    const cachedFootprint =
      typeof this.actorIndex?.getActorFootprint === "function" ? this.actorIndex.getActorFootprint(actor) : undefined;
    const tiles =
      cachedFootprint && cachedFootprint.length > 0 ? cachedFootprint : getTileCoordsUnderObject(this.tilemap, actor);
    return isAnyActorBaseTileVisible(tiles, this.visibleTiles, (x, y) => this.getTileKey(x, y));
  }

  /** Handles the local projectile notification without introducing it into deterministic simulation state. */
  private onProjectileFired(payload: ProjectileFiredSceneEventPayload): void {
    const policy = temporaryActorVisibilityPolicy.projectileFiredAtCurrentPlayer;
    if (!policy.enabled || !isGameObjectActiveInActiveScene(payload.attacker)) return;
    const currentPlayerNumber = this.replayViewerPlayer ?? getCurrentPlayerNumber(this.scene);
    const targetOwner = getActorComponent(payload.target, OwnerComponent)?.getOwner();
    if (
      currentPlayerNumber === undefined ||
      (this.replayVision
        ? !arePlayersAllied(this.scene, currentPlayerNumber, targetOwner)
        : targetOwner !== currentPlayerNumber) ||
      this.isActorBaseVisible(payload.attacker)
    ) {
      return;
    }
    this.requestTemporaryActorVisibility(
      payload.attacker,
      TemporaryActorVisibilityReason.ProjectileFiredAtCurrentPlayer,
      policy.durationMs
    );
  }

  /** Cancels and removes every local temporary-reveal timer for an actor that left the scene. */
  private clearTemporaryActorVisibility(actorId: string): void {
    const timers = this.temporaryVisibilityTimers.get(actorId);
    if (!timers) return;
    timers.forEach((timer) => timer.remove(false));
    this.temporaryVisibilityTimers.delete(actorId);
  }

  private setActorVisibleByFow(actor: GameObject, visible: boolean): void {
    const visionComponent = getActorComponent(actor, VisionComponent);
    if (
      !visionComponent &&
      !this.isSpectator &&
      this.fowMode !== FogOfWarMode.ALL_VISIBLE &&
      getActorComponent(actor, OwnerComponent)?.getOwner() === undefined
    )
      return;
    const healthComponent = getActorComponent(actor, HealthComponent);
    if (healthComponent && healthComponent.hidden) {
      visible = false;
    }
    // Keep units hidden when they are inside a container (e.g. loaded onto a ship)
    const containableComponent = getActorComponent(actor, ContainableComponent);
    if (containableComponent && containableComponent.isContained()) {
      visible = false;
    }
    // Armed enemy traps remain invisible to non-spectators even when fog of war is fully revealed.
    const currentPlayerNumber =
      this.replayViewerPlayer ?? (this.scene instanceof BaseScene ? getCurrentPlayerNumber(this.scene) : undefined);
    const concealedFromCurrentPlayer =
      !this.isSpectator &&
      (this.hasReplayPerspective || isActorArmedGroundTrap(actor)) &&
      isActorConcealedFromPlayer(actor, currentPlayerNumber);
    if (concealedFromCurrentPlayer) {
      visible = false;
    }
    if (visionComponent) visionComponent.visibilityByCurrentPlayer = visible;
    getGameObjectVisibility(actor)?.setVisible(visible);
    const previousVisibility = this.actorFowVisibility?.get(actor);
    if (!visible && previousVisibility && this.hasReplayPerspective) {
      const id = getActorComponent(actor, IdComponent)?.id;
      if (id && getActorComponent(actor, SelectableComponent)?.getSelected()) {
        emitEventSelection(this.scene, "selection.removed", [id]);
      }
    }
    if (concealedFromCurrentPlayer) getActorComponent(actor, SelectableComponent)?.setSelected(false);
    if (previousVisibility !== visible) {
      this.actorFowVisibility?.set(actor, visible);
      this.actorVisibilityChanged?.emit({ actor, visible });
    }
  }

  /** A mobile map prop needs a new fog shade even when every player's vision footprint is unchanged. */
  private onSceneryActorMoved(actor: GameObject): void {
    if (!this.mapScenery.has(actor)) return;
    this.sceneryTileCache.delete(actor);
    this.updateSceneryFog([actor]);
  }

  /** Scenery takes the same shade as its base tile while owned units and buildings use actor visibility. */
  private updateSceneryFog(objects: readonly GameObject[] = this.mapObjects): void {
    const explored = { color: this.COLOR_EXPLORED, alpha: this.ALPHA_EXPLORED };
    const unexplored = { color: this.COLOR_UNEXPLORED, alpha: this.unexploredAlpha };
    for (const object of objects) {
      if (!object.scene || !FogScenery.supports(object)) continue;
      let shade: FogShade | undefined;
      if (
        this.fowMode !== FogOfWarMode.ALL_VISIBLE &&
        !getActorComponent(object, VisionComponent) &&
        getActorComponent(object, OwnerComponent)?.getOwner() === undefined
      ) {
        let tile = this.sceneryTileCache?.get(object);
        if (tile === undefined) {
          tile = getGameObjectCurrentTile(object) ?? null;
          this.sceneryTileCache?.set(object, tile);
        }
        if (tile) {
          const visibility = this.getTileVisibility(tile.x, tile.y);
          shade = visibility === "visible" ? undefined : visibility === "explored" ? explored : unexplored;
        }
      }
      this.sceneryFog.apply(object, shade);
      getFlatViewAdapter(this.scene)?.syncSceneryFog(object, shade);
    }
  }

  private get unexploredAlpha(): number {
    return this.fowMode === FogOfWarMode.FULL_EXPLORATION
      ? this.ALPHA_UNEXPLORED_FULL_EXPLORATION_MODE
      : this.ALPHA_UNEXPLORED_PE_EXPLORED_MODE;
  }

  /** Identifies observer clients without asking the player-only scene getter for a missing player. */
  private get isSpectator(): boolean {
    return this.scene instanceof BaseScene && this.scene.isSpectator && !this.hasReplayPerspective;
  }

  /** Returns all faction sources for observers and only the local faction for players. */
  private getVisionPlayerNumbers(): number[] {
    if (this.isSpectator) {
      return getPlayers(this.scene)
        .map((player) => player.playerNumber)
        .filter((playerNumber): playerNumber is number => playerNumber !== undefined);
    }
    const currentPlayerNumber = getCurrentPlayerNumber(this.scene);
    return currentPlayerNumber === undefined ? [] : [currentPlayerNumber];
  }

  /**
   * Draws a contiguous run of `runLength` isometric diamond tiles along +x as a single 4-vertex parallelogram.
   * For runLength === 1 this is identical to a single diamond tile; for runLength > 1 it eliminates
   * (runLength - 1) separate fillPath/earcut triangulations in GraphicsWebGLRenderer.
   */
  private drawIsometricTileSpan(
    x: number,
    y: number,
    runLength: number,
    width: number,
    height: number,
    color: number,
    alpha: number,
    setStyle: boolean
  ): void {
    if (setStyle) {
      this.fowLayer.fillStyle(color, alpha);
    }

    const halfWidth = width / 2;
    const halfHeight = height / 2;

    this.fowLayer.beginPath();
    this.fowLayer.moveTo(x + halfWidth, y); // Top of first tile
    this.fowLayer.lineTo(x + (runLength + 1) * halfWidth, y + runLength * halfHeight); // Right of last tile
    this.fowLayer.lineTo(x + runLength * halfWidth, y + (runLength + 1) * halfHeight); // Bottom of last tile
    this.fowLayer.lineTo(x, y + halfHeight); // Left of first tile
    this.fowLayer.closePath();
    this.fowLayer.fillPath();
  }

  /**
   * Draws an isometric diamond shape at the specified world coordinates
   */
  private drawIsometricTile(x: number, y: number, width: number, height: number, color: number, alpha: number): void {
    this.drawIsometricTileSpan(x, y, 1, width, height, color, alpha, true);
  }

  private refreshFogForCamera(camera: Phaser.Cameras.Scene2D.Camera): void {
    if (this.renderViewport.needsRedraw(camera)) this.redrawFogOfWar(true, camera);
  }

  private redrawFogOfWar(force = false, camera = this.scene.cameras.main): void {
    // Observer visibility is a local presentation policy, not an AI vision source.
    if (this.isSpectator) {
      this.renderViewport.capture(camera);
      this.fowLayer.clear();
      return;
    }
    if (!force && this.dirtyTiles.size === 0) {
      return;
    }
    this.renderViewport.capture(camera);
    if (this.fowMode === FogOfWarMode.ALL_VISIBLE) {
      this.fowLayer.clear();
      return;
    }
    const alphaUnexplored = this.unexploredAlpha;

    // Clear the previous coverage: newly transparent tiles cannot be painted over old fog.
    // Logical fog still covers the whole map; only submitted polygons are bounded to this camera.
    this.fowLayer.clear();

    const endX = this.startX + this.gridWidth;
    const endY = this.startY + this.gridHeight;
    const useBatchedSpans = this.drawTileAtWorldPos === FogOfWarComponent.prototype.drawTileAtWorldPos;

    if (!useBatchedSpans) {
      for (let y = this.startY; y < endY; y++) {
        for (let x = this.startX; x < endX; x++) {
          const tileKey = this.getTileKey(x, y);
          const worldPos = this.tileWorldPosCache.get(tileKey);

          if (worldPos && this.renderViewport.intersectsTile(worldPos.x, worldPos.y)) {
            this.drawTileAtWorldPos(worldPos.x, worldPos.y, tileKey, alphaUnexplored);
          }
        }
      }
      this.dirtyTiles.clear();
      return;
    }

    const halfWidth = this.tileWidth / 2;
    const halfHeight = this.tileHeight / 2;
    let currentShade = 0; // 0 = unset, 1 = explored, 2 = unexplored

    for (let y = this.startY; y < endY; y++) {
      let runShade = 0;
      let runStartX = 0;
      let runStartY = 0;
      let runLength = 0;

      const flushRun = () => {
        if (runLength === 0) return;
        const color = runShade === 1 ? this.COLOR_EXPLORED : this.COLOR_UNEXPLORED;
        const alpha = runShade === 1 ? this.ALPHA_EXPLORED : alphaUnexplored;
        const styleChanged = runShade !== currentShade;
        currentShade = runShade;
        this.drawIsometricTileSpan(
          runStartX,
          runStartY,
          runLength,
          this.tileWidth,
          this.tileHeight,
          color,
          alpha,
          styleChanged
        );
        runShade = 0;
        runLength = 0;
      };

      for (let x = this.startX; x < endX; x++) {
        const tileKey = this.getTileKey(x, y);
        const worldPos = this.tileWorldPosCache.get(tileKey);

        if (!worldPos || !this.renderViewport.intersectsTile(worldPos.x, worldPos.y)) {
          flushRun();
          continue;
        }

        const shade = this.visibleTiles.has(tileKey) ? 0 : this.exploredTiles.has(tileKey) ? 1 : 2;
        if (shade === 0) {
          flushRun();
          continue;
        }

        if (
          runLength > 0 &&
          shade === runShade &&
          worldPos.x === runStartX + runLength * halfWidth &&
          worldPos.y === runStartY + runLength * halfHeight
        ) {
          runLength++;
        } else {
          flushRun();
          runShade = shade;
          runStartX = worldPos.x;
          runStartY = worldPos.y;
          runLength = 1;
        }
      }
      flushRun();
    }

    // Clear dirty tiles set after redraw
    this.dirtyTiles.clear();
  }

  /**
   * Draw a single tile at the given world position
   */
  private drawTileAtWorldPos(worldX: number, worldY: number, tileKey: number, alphaUnexplored: number): void {
    if (this.visibleTiles.has(tileKey)) {
      // Currently visible - no fog
    } else if (this.exploredTiles.has(tileKey)) {
      // Explored but not currently visible
      this.drawIsometricTile(worldX, worldY, this.tileWidth, this.tileHeight, this.COLOR_EXPLORED, this.ALPHA_EXPLORED);
    } else {
      // Unexplored
      this.drawIsometricTile(worldX, worldY, this.tileWidth, this.tileHeight, this.COLOR_UNEXPLORED, alphaUnexplored);
    }
  }

  /** Includes local presentation overrides for effects that must disappear when a tile is obscured. */
  public isTileCurrentlyRevealed(x: number, y: number): boolean {
    return this.fowMode === FogOfWarMode.ALL_VISIBLE || this.getTileVisibility(x, y) === "visible";
  }

  public getTileVisibility(x: number, y: number): "visible" | "explored" | "unexplored" {
    if (this.isSpectator || (this.replayVision && this.fowMode === FogOfWarMode.ALL_VISIBLE)) return "visible";
    const tileKey = this.getTileKey(x, y);

    if (this.visibleTiles.has(tileKey)) {
      return "visible";
    } else if (this.exploredTiles.has(tileKey)) {
      return "explored";
    } else {
      return "unexplored";
    }
  }

  public resetFogOfWar(): void {
    this.exploredTiles.clear();
    this.visibleTiles.clear();
    this.visionTilesCache.clear();
    this.sceneryFogNeedsFullRefresh = true;
    this.lastVisionSignature = "";
    this.needsFullActorScan = true;
    this.drawInitialFog();
    this.tilesVisibilityChanged?.emit({ fullRefresh: true, tiles: [] });
  }

  public revealEntireMap(): void {
    this.setMode(FogOfWarMode.ALL_VISIBLE);
    this.updateFogOfWar();
  }

  /**
   * Clear the vision tiles cache (useful when objects move significantly or are destroyed)
   */
  public clearVisionCache(): void {
    this.visionTilesCache.clear();
    this.lastVisionSignature = "";
  }

  private destroy(): void {
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.destroy, this);
    this.replaySubscriptions.unsubscribe();
    this.sceneryMovementSubscription.unsubscribe();
    this.scene?.events.off(
      NavigationService.UpdateNavigationEvent,
      this.throttleUpdateFogOfWarFrameNonDeterministic,
      this
    );
    this.scene?.events.off(Phaser.Scenes.Events.UPDATE, this.throttleUpdateFogOfWarFrameNonDeterministic, this);
    this.scene?.events.off(ProjectileFiredSceneEvent, this.onProjectileFired, this);
    this.scene?.events.off(TRAP_VISIBILITY_CHANGED_EVENT, this.onTrapVisibilityChanged, this);

    // Clear all caches
    this.visionTilesCache.clear();
    this.tileWorldPosCache.clear();
    this.playerActors.clear();
    this.temporaryVisibilityTimers.forEach((_, actorId) => this.clearTemporaryActorVisibility(actorId));
    this.tilesVisibilityChanged?.complete();
    this.actorVisibilityChanged?.complete();

    if (this.fowLayer) {
      this.fowLayer.destroy();
    }
  }
}
