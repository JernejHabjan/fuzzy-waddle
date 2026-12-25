import type Phaser from "phaser";
import type { Subscription } from "rxjs";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { getCurrentPlayerNumber } from "../../data/scene-data";
import { TRAP_VISIBILITY_CHANGED_EVENT } from "../../entity/components/building/trap-visibility.helper";
import { PlayerActionsHandler } from "../../player/human-controller/player-actions-handler";
import type HudProbableWaffle from "../../world/scenes/hud-scenes/HudProbableWaffle";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { FogOfWarComponent, FogOfWarMode } from "../../world/tilemap/fog-of-war.component";
import type { FogTilesVisibilityChangedEvent } from "../../world/tilemap/fog-of-war/fog-tiles-visibility-changed-event";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { MinimapActorMarkerRenderer } from "./minimap-actor-marker-renderer";
import { MinimapEnemySpawnOverlay } from "./minimap-enemy-spawn-overlay";
import type { MinimapLayout } from "./minimap-layout";
import type { MinimapReactiveControllerHost } from "./minimap-reactive-controller-host";
import { resolveMinimapViewport } from "./minimap-signal-projection";
import { MinimapTerrainRenderer } from "./minimap-terrain-renderer";

/**
 * Coordinates reactive, incremental minimap terrain and actor-marker rendering without per-frame polling.
 * Subscribes to {@link ActorIndexSystem} and {@link FogOfWarComponent} events, coalesces dirty tile/actor
 * updates with a short trailing timer, and delegates rendering to {@link MinimapTerrainRenderer} and
 * {@link MinimapActorMarkerRenderer}.
 */
export class MinimapReactiveController {
  private readonly terrainRenderer: MinimapTerrainRenderer;
  private readonly actorMarkerRenderer: MinimapActorMarkerRenderer;
  private readonly enemySpawnOverlay: MinimapEnemySpawnOverlay;
  private readonly dirtyTileKeys = new Set<number>();
  private readonly dirtyActors = new Set<Phaser.GameObjects.GameObject>();
  private readonly subscriptions: Subscription[] = [];

  private probableWaffleScene?: ProbableWaffleScene;
  private hudScene?: HudProbableWaffle;
  private fogOfWarComponent?: FogOfWarComponent;
  private actorIndexSystem?: ActorIndexSystem;
  private playerActionsHandler?: PlayerActionsHandler;
  private currentLayout?: MinimapLayout;
  private pendingFlushTimer?: Phaser.Time.TimerEvent;
  private fullTerrainColorRefresh = false;
  private fullActorRefresh = false;

  constructor(private readonly host: MinimapReactiveControllerHost) {
    this.terrainRenderer = new MinimapTerrainRenderer(host);
    this.actorMarkerRenderer = new MinimapActorMarkerRenderer(host.lastBuildingsThreshold);
    this.enemySpawnOverlay = new MinimapEnemySpawnOverlay();
  }

  initialize(probableWaffleScene: ProbableWaffleScene, hudScene: HudProbableWaffle): void {
    this.clearSubscriptions();
    if (this.probableWaffleScene !== probableWaffleScene || this.hudScene !== hudScene) {
      this.terrainRenderer.destroy();
      this.actorMarkerRenderer.destroy();
      this.enemySpawnOverlay.destroy();
      this.currentLayout = undefined;
    }
    this.probableWaffleScene = probableWaffleScene;
    this.hudScene = hudScene;
    this.fogOfWarComponent = getSceneComponent(probableWaffleScene, FogOfWarComponent);
    this.actorIndexSystem = getSceneService(probableWaffleScene, ActorIndexSystem);
    this.playerActionsHandler = getSceneService(probableWaffleScene, PlayerActionsHandler);
    this.enemySpawnOverlay.initialize(probableWaffleScene, hudScene);
    this.subscribeToEvents();
    this.redrawFull();
  }

  /** Recomputes minimap layout (init/resize) and synchronizes terrain and actor markers immediately. */
  redrawFull(): void {
    this.cancelPendingFlush();
    if (!this.probableWaffleScene || !this.hudScene) return;

    const sceneWidth = this.hudScene.scale.width;
    if (sceneWidth <= this.host.minimapHideBreakpoint) {
      this.currentLayout = undefined;
      this.terrainRenderer.setVisible(false);
      this.actorMarkerRenderer.releaseAll();
      this.enemySpawnOverlay.setVisible(false);
      return;
    }

    const tileMapComponent = getSceneComponent(this.probableWaffleScene, TilemapComponent);
    if (!tileMapComponent) throw new Error("Tilemap component not found on parent scene");

    const widthInTiles = tileMapComponent.tilemap.width;
    const { widthInPixels, x, y } = resolveMinimapViewport({
      ...this.host,
      sceneWidth,
      sceneHeight: this.hudScene.scale.height,
      minimapContentScale: this.host.getContentScale?.()
    });
    const pixelWidth = widthInPixels / widthInTiles;
    const pixelHeight = widthInPixels / 2 / widthInTiles;
    const layout: MinimapLayout = {
      widthInPixels,
      widthInTiles,
      x,
      y,
      pixelWidth,
      pixelHeight,
      offsetX: widthInPixels / 2 - pixelWidth / 2
    };

    const previousLayout = this.currentLayout;
    const geometryChanged =
      !previousLayout ||
      previousLayout.widthInPixels !== layout.widthInPixels ||
      previousLayout.widthInTiles !== layout.widthInTiles ||
      previousLayout.x !== layout.x ||
      previousLayout.y !== layout.y;
    const cellSizeChanged =
      !previousLayout ||
      previousLayout.pixelWidth !== layout.pixelWidth ||
      previousLayout.pixelHeight !== layout.pixelHeight;

    this.currentLayout = layout;
    this.dirtyTileKeys.clear();
    this.dirtyActors.clear();
    this.fullTerrainColorRefresh = false;
    this.fullActorRefresh = false;

    if (geometryChanged) {
      this.terrainRenderer.syncLayout(
        this.probableWaffleScene,
        this.hudScene,
        this.fogOfWarComponent,
        this.playerActionsHandler,
        layout,
        tileMapComponent.data
      );
    } else {
      this.terrainRenderer.recolorAll(this.fogOfWarComponent, layout, tileMapComponent.data);
    }

    this.syncAllActors(layout, tileMapComponent.tilemap, cellSizeChanged);
    this.enemySpawnOverlay.syncLayout(layout, tileMapComponent.tilemap);
  }

  /** Flushes all coalesced dirty tile and actor updates immediately. */
  flushPendingUpdates(): void {
    this.cancelPendingFlush();
    if (!this.probableWaffleScene || !this.hudScene || !this.currentLayout) return;
    if (this.hudScene.scale.width < this.host.minimapHideBreakpoint) return;

    const tileMapComponent = getSceneComponent(this.probableWaffleScene, TilemapComponent);
    if (!tileMapComponent) return;

    const layout = this.currentLayout;
    if (this.fullTerrainColorRefresh) {
      this.fullTerrainColorRefresh = false;
      this.dirtyTileKeys.clear();
      this.terrainRenderer.recolorAll(this.fogOfWarComponent, layout, tileMapComponent.data);
    } else if (this.dirtyTileKeys.size > 0) {
      const keys = Array.from(this.dirtyTileKeys);
      this.dirtyTileKeys.clear();
      for (const key of keys) {
        const tileY = Math.floor(key / layout.widthInTiles);
        const tileX = key - tileY * layout.widthInTiles;
        this.terrainRenderer.recolorTile(this.fogOfWarComponent, tileMapComponent.data, tileX, tileY);
      }
      this.terrainRenderer.refreshTexture();
    }

    if (this.fullActorRefresh) {
      this.fullActorRefresh = false;
      this.dirtyActors.clear();
      this.syncAllActors(layout, tileMapComponent.tilemap, false);
    } else if (this.dirtyActors.size > 0) {
      const actors = Array.from(this.dirtyActors);
      this.dirtyActors.clear();
      const currentPlayer = getCurrentPlayerNumber(this.probableWaffleScene);
      for (const actor of actors) {
        if (this.actorIndexSystem && !this.actorIndexSystem.hasActor(actor)) continue;
        this.actorMarkerRenderer.syncActor(
          this.hudScene,
          this.fogOfWarComponent,
          actor,
          currentPlayer,
          layout,
          tileMapComponent.tilemap
        );
      }
    }
    this.actorMarkerRenderer.flushGraphics(this.hudScene, layout);
  }

  destroy(): void {
    this.cancelPendingFlush();
    this.clearSubscriptions();
    this.terrainRenderer.destroy();
    this.actorMarkerRenderer.destroy();
    this.enemySpawnOverlay.destroy();
    this.dirtyTileKeys.clear();
    this.dirtyActors.clear();
    this.currentLayout = undefined;
  }

  private subscribeToEvents(): void {
    this.probableWaffleScene?.events.on(TRAP_VISIBILITY_CHANGED_EVENT, this.onActorVisibilityChanged);

    if (this.actorIndexSystem) {
      this.subscriptions.push(
        this.actorIndexSystem.actorRegistered.subscribe((actor) => this.onActorAddedOrUpdated(actor)),
        this.actorIndexSystem.actorUnregistered.subscribe((actor) => this.onActorRemoved(actor)),
        this.actorIndexSystem.actorMoved.subscribe(({ actor }) => this.markActorDirty(actor)),
        this.actorIndexSystem.actorOwnershipChanged.subscribe(({ actor, newOwner }) =>
          this.onActorAddedOrUpdated(actor, newOwner ?? null)
        ),
        this.actorIndexSystem.actorComponentsChanged.subscribe((actor) => this.onActorAddedOrUpdated(actor)),
        this.actorIndexSystem.actorAppearanceChanged.subscribe((actor) => this.markActorDirty(actor))
      );
    }

    if (this.fogOfWarComponent) {
      this.subscriptions.push(
        this.fogOfWarComponent.tilesVisibilityChanged.subscribe((event) => this.onFogTilesChanged(event)),
        this.fogOfWarComponent.actorVisibilityChanged.subscribe(({ actor }) => this.onActorVisibilityChanged(actor))
      );
    }
  }

  private readonly onActorVisibilityChanged = (actor: Phaser.GameObjects.GameObject): void => {
    if (this.actorIndexSystem && !this.actorIndexSystem.hasActor(actor)) return;
    this.markActorDirty(actor);
  };

  private onActorAddedOrUpdated(actor: Phaser.GameObjects.GameObject, ownerOverride?: number | null): void {
    const affectedSiblings = this.actorMarkerRenderer.syncActorBuildingMembership(actor, ownerOverride);
    affectedSiblings.forEach((sibling) => this.dirtyActors.add(sibling));
    this.markActorDirty(actor);
  }

  private onActorRemoved(actor: Phaser.GameObjects.GameObject): void {
    this.dirtyActors.delete(actor);
    const affectedSiblings = this.actorMarkerRenderer.removeActor(actor);
    if (affectedSiblings.length > 0) {
      affectedSiblings.forEach((sibling) => this.dirtyActors.add(sibling));
    }
    this.scheduleFlush();
  }

  private onFogTilesChanged(event: FogTilesVisibilityChangedEvent): void {
    if (event.fullRefresh) {
      this.fullTerrainColorRefresh = true;
      this.fullActorRefresh = true;
      this.scheduleFlush();
      return;
    }

    if (!this.currentLayout || event.tiles.length === 0) return;
    const widthInTiles = this.currentLayout.widthInTiles;
    const isFullExploration = this.fogOfWarComponent?.getMode() === FogOfWarMode.FULL_EXPLORATION;
    let markedAny = false;
    for (const tile of event.tiles) {
      if (tile.x < 0 || tile.y < 0 || tile.x >= widthInTiles || tile.y >= widthInTiles) continue;
      const key = tile.y * widthInTiles + tile.x;
      this.dirtyTileKeys.add(key);
      markedAny = true;
      if (isFullExploration) {
        const occupying = this.actorMarkerRenderer.getActorsOnTileKey(key);
        occupying?.forEach((actor) => this.dirtyActors.add(actor));
      }
    }
    if (markedAny) {
      this.scheduleFlush();
    }
  }

  private markActorDirty(actor: Phaser.GameObjects.GameObject): void {
    this.dirtyActors.add(actor);
    this.scheduleFlush();
  }

  private syncAllActors(layout: MinimapLayout, tilemap: Phaser.Tilemaps.Tilemap, cellSizeChanged: boolean): void {
    if (!this.actorIndexSystem || !this.probableWaffleScene || !this.hudScene) {
      this.actorMarkerRenderer.releaseAll();
      return;
    }
    const allActors = this.actorIndexSystem.getAllIdActors();
    const currentPlayer = getCurrentPlayerNumber(this.probableWaffleScene);
    this.actorMarkerRenderer.syncAllActors(
      this.hudScene,
      this.fogOfWarComponent,
      allActors,
      currentPlayer,
      layout,
      tilemap,
      cellSizeChanged
    );
  }

  private scheduleFlush(): void {
    if (!this.currentLayout || !this.hudScene) return;
    if (this.hudScene.scale.width < this.host.minimapHideBreakpoint) return;
    const delayMs = this.host.flushDelayMs ?? 120;
    if (delayMs <= 0 || !this.hudScene.time?.delayedCall) {
      this.flushPendingUpdates();
      return;
    }
    if (this.pendingFlushTimer) return;
    // Intentional wall-clock UI coalesce timer: caps burst redraw rate while keeping idle work at zero.
    this.pendingFlushTimer = this.hudScene.time.delayedCall(delayMs, () => {
      this.pendingFlushTimer = undefined;
      this.flushPendingUpdates();
    });
  }

  private cancelPendingFlush(): void {
    this.pendingFlushTimer?.remove(false);
    this.pendingFlushTimer = undefined;
  }

  private clearSubscriptions(): void {
    this.probableWaffleScene?.events.off(TRAP_VISIBILITY_CHANGED_EVENT, this.onActorVisibilityChanged);
    this.subscriptions.forEach((subscription) => subscription.unsubscribe());
    this.subscriptions.length = 0;
  }
}
