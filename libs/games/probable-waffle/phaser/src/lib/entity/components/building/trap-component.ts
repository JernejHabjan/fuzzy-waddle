import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { TrapComponentData, TrapState } from "@fuzzy-waddle/probable-waffle-protocol";
import type { TrapDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/trap-definition";
import { TrapStateMachine } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/trap-state-machine";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import {
  getGameObjectLogicalTransform,
  getGameObjectVisibility,
  isGameObjectActiveInActiveScene,
  isWaterUnit,
  onObjectReady
} from "../../../data/game-object-helper";
import { getCenterTileCoordUnderObject, getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { AudioSprites } from "../../../sfx/audio-sprites";
import { SharedActorActionsSfx } from "../../../sfx/shared-actor-actions-sfx";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { AudioService } from "../../../world/services/audio.service";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ContainableComponent } from "./containable-component";
import { replaceMapTileWithTilesetTile } from "./trap-tile-replacement";
import type { TrapTriggeredEventPayload } from "./trap-triggered-event-payload";
import {
  type ConcealableTrapComponent,
  registerConcealableTrapComponent,
  TRAP_VISIBILITY_CHANGED_EVENT
} from "./trap-visibility.helper";

export type { TrapTriggeredEventPayload } from "./trap-triggered-event-payload";

/**
 * Runtime Phaser component for single-use ground traps (e.g. Spike Trap, Thin Ice Piranhas Trap).
 *
 * Bridges the pure {@link TrapStateMachine} to Phaser simulation ticks, enemy
 * ground-unit tile overlap checks, optional broken-tile replacement, deterministic
 * multi-target damage, trigger presentation events / spatial SFX, concealment
 * refresh events, silent post-trigger cleanup, and save/load persistence.
 */
export class TrapComponent implements ConcealableTrapComponent {
  static readonly StateChangedEvent = "trap-state-changed";
  static readonly TriggeredEvent = "trap-triggered";

  private readonly machine: TrapStateMachine;
  private tickSubscription?: Subscription;
  private constructionSubscription?: Subscription;
  private wasConstructed = false;
  private initialized = false;
  private destroyed = false;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly trapDefinition: TrapDefinition
  ) {
    this.machine = new TrapStateMachine(trapDefinition);
    this.gameObject.on(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    onObjectReady(this.gameObject, this.init, this);
  }

  /** Returns the current trap lifecycle state. */
  getState(): TrapState {
    return this.machine.getState();
  }

  /** Returns true when construction is finished (or the actor has no construction site). */
  isConstructed(): boolean {
    const site = getActorComponent(this.gameObject, ConstructionSiteComponent);
    return !site || site.isFinished;
  }

  /** Returns true when the trap is finished constructing and still armed/concealed from enemies. */
  isConcealedFromEnemies(): boolean {
    return this.isConstructed() && this.machine.isConcealedFromEnemies();
  }

  /** Captures save/load-safe trap state. */
  getData(): TrapComponentData {
    return this.machine.getData();
  }

  /** Restores trap state from persisted or replicated actor data. */
  setData(data: Partial<TrapComponentData>): void {
    this.machine.setData(data);
    this.emitStateAndVisibilityChanged();
  }

  private init(): void {
    if (this.initialized || this.destroyed || !this.gameObject.scene) return;
    this.initialized = true;
    this.wasConstructed = this.isConstructed();

    const constructionSite = getActorComponent(this.gameObject, ConstructionSiteComponent);
    if (constructionSite) {
      this.constructionSubscription = constructionSite.constructionStateChanged.subscribe(() => {
        this.handleConstructionCompletion();
      });
    }

    const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
    if (tickService) {
      this.tickSubscription = tickService.tick$.subscribe(() => this.onSimulationTick());
    }

    this.emitStateAndVisibilityChanged();
  }

  private handleActorDataChanged(): void {
    this.handleConstructionCompletion();
  }

  private handleConstructionCompletion(): void {
    const constructed = this.isConstructed();
    if (constructed && !this.wasConstructed) {
      this.wasConstructed = true;
      this.emitStateAndVisibilityChanged();
    }
  }

  private onSimulationTick(): void {
    if (this.destroyed || !isGameObjectActiveInActiveScene(this.gameObject)) return;
    if (!this.isConstructed()) return;

    if (this.machine.getState() === "expired") {
      this.removeTrapSilently();
      return;
    }

    const victims = this.machine.getState() === "armed" ? this.findTriggerTargets() : [];
    const result = this.machine.step(SimulationTickService.TICK_INTERVAL_MS, victims.length > 0);

    if (result.stateChanged) {
      this.emitStateAndVisibilityChanged();
    }
    if (result.triggeredNow) {
      this.applyTriggerEffects(victims);
    }
    if (result.expiredNow) {
      this.removeTrapSilently();
    }
  }

  /**
   * Finds all living, uncontained enemy ground units (including siege engines and mobs)
   * currently overlapping the trap's tile(s), sorted deterministically by actor ID.
   */
  private findTriggerTargets(): Phaser.GameObjects.GameObject[] {
    const scene = this.gameObject.scene;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    if (!tilemap || !actorIndex) return [];

    const trapTiles = getTileCoordsUnderObject(tilemap, this.gameObject);
    if (trapTiles.length === 0) return [];

    const enemies = actorIndex.getEnemyCandidates(this.gameObject);
    const victims: Phaser.GameObjects.GameObject[] = [];

    for (const enemy of enemies) {
      if (!enemy.active) continue;
      // Only mobile ground units trigger traps (exclude buildings, flying/water units, and garrisoned/boarded units).
      if (!getActorComponent(enemy, ActorTranslateComponent)) continue;
      if (getActorComponent(enemy, FlyingComponent)) continue;
      if (isWaterUnit(enemy)) continue;
      if (getActorComponent(enemy, ContainableComponent)?.isContained()) continue;

      const health = getActorComponent(enemy, HealthComponent);
      if (!health || health.killed) continue;

      const enemyTiles = getTileCoordsUnderObject(tilemap, enemy);
      const tilesToCheck =
        enemyTiles.length > 0
          ? enemyTiles
          : (() => {
              const center = getCenterTileCoordUnderObject(tilemap, enemy);
              return center ? [center] : [];
            })();

      const overlapsTrap = tilesToCheck.some((enemyTile) =>
        trapTiles.some((trapTile) => trapTile.x === enemyTile.x && trapTile.y === enemyTile.y)
      );
      if (overlapsTrap) {
        victims.push(enemy);
      }
    }

    victims.sort((a, b) => {
      const idA = getActorComponent(a, IdComponent)?.id ?? "";
      const idB = getActorComponent(b, IdComponent)?.id ?? "";
      return idA < idB ? -1 : idA > idB ? 1 : 0;
    });

    return victims;
  }

  private applyTriggerEffects(victims: readonly Phaser.GameObjects.GameObject[]): void {
    const scene = this.gameObject.scene;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const trapTile = tilemap
      ? (getTileCoordsUnderObject(tilemap, this.gameObject)[0] ??
        getCenterTileCoordUnderObject(tilemap, this.gameObject) ??
        undefined)
      : undefined;

    const tileReplaced =
      tilemap &&
      trapTile &&
      this.trapDefinition.brokenTilesetName !== undefined &&
      this.trapDefinition.brokenTileLocalId !== undefined
        ? replaceMapTileWithTilesetTile(
            tilemap,
            trapTile,
            this.trapDefinition.brokenTilesetName,
            this.trapDefinition.brokenTileLocalId
          )
        : false;

    const visibility = getGameObjectVisibility(this.gameObject);
    if (this.trapDefinition.brokenTilesetName === undefined && (!visibility || visibility.visible)) {
      const audioService = getSceneService(scene, AudioService);
      audioService?.playSpatialAudioSprite(
        this.gameObject,
        AudioSprites.SHARED_ACTOR_ACTIONS,
        SharedActorActionsSfx.SPEAR_STAB_HIT_1
      );
    }

    const damagedActorIds: string[] = [];
    for (const victim of victims) {
      if (!victim.active) continue;
      const health = getActorComponent(victim, HealthComponent);
      if (!health || health.killed) continue;
      health.takeDamage(this.trapDefinition.damage, this.trapDefinition.damageType, this.gameObject);
      const id = getActorComponent(victim, IdComponent)?.id;
      if (id) damagedActorIds.push(id);
    }

    const { worldX, worldY } = this.resolveTriggerWorldPosition(scene, trapTile);
    const payload: TrapTriggeredEventPayload = {
      tile: trapTile ?? { x: 0, y: 0 },
      worldX,
      worldY,
      tileReplaced,
      damagedActorIds
    };
    this.gameObject.emit(TrapComponent.TriggeredEvent, payload);
  }

  private resolveTriggerWorldPosition(
    scene: Phaser.Scene,
    trapTile: { x: number; y: number } | undefined
  ): { worldX: number; worldY: number } {
    if (trapTile) {
      try {
        const center = IsoHelper.isometricTileToWorldXY(scene, trapTile.x, trapTile.y);
        return { worldX: center.x, worldY: center.y };
      } catch {
        // Fall back to logical transform when scene has no isometric tilemap metadata (e.g. unit tests).
      }
    }
    const fallback = getGameObjectLogicalTransform(this.gameObject);
    return { worldX: fallback?.x ?? 0, worldY: fallback?.y ?? 0 };
  }

  private removeTrapSilently(): void {
    const health = getActorComponent(this.gameObject, HealthComponent);
    if (health) {
      health.destroyActorSilently();
      return;
    }
    if (this.gameObject.active) {
      this.gameObject.destroy();
    }
  }

  private emitStateAndVisibilityChanged(): void {
    if (this.destroyed) return;
    this.gameObject.emit(TrapComponent.StateChangedEvent, this.getData());
    this.gameObject.scene?.events.emit(TRAP_VISIBILITY_CHANGED_EVENT, this.gameObject);
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.constructionSubscription?.unsubscribe();
    this.constructionSubscription = undefined;
    this.gameObject.off(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.gameObject.off(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }
}

registerConcealableTrapComponent(TrapComponent);
