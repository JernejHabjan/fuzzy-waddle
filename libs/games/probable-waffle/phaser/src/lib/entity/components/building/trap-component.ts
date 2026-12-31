import Phaser from "phaser";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { Subscription } from "rxjs";
import type { TrapComponentData, TrapState } from "@fuzzy-waddle/probable-waffle-protocol";
import type { TrapDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/trap-definition";
import { TrapStateMachine } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/trap-state-machine";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import { arePlayersAllied } from "../../../data/player-relation";
import { getCurrentPlayerNumber } from "../../../data/scene-data";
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
import { NavigationService } from "../../../world/services/navigation.service";
import { TerrainType } from "../../../world/services/navigation-terrain-type";
import { AudioService } from "../../../world/services/audio.service";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { markGameObjectIgnoreSceneLighting } from "../../../world/services/lighting/lighting-game-object-meta";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { OwnerComponent } from "../owner-component";
import { HealthComponent } from "../combat/components/health-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ContainableComponent } from "./containable-component";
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
 * ground-unit overlap, snow-dependent expiry, deterministic multi-target damage,
 * reveal deadlines, trigger presentation, and save/load persistence.
 */
export class TrapComponent implements ConcealableTrapComponent {
  static readonly StateChangedEvent = "trap-state-changed";
  static readonly TriggeredEvent = "trap-triggered";

  private readonly machine: TrapStateMachine;
  private readonly revealDeadlines = new Map<PlayerNumber, number>();
  private revealHighlight?: Phaser.GameObjects.Graphics;
  private tickService?: SimulationTickService;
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

  /** Grants detection to the caster's team while ordinary vision still applies. */
  revealForPlayer(playerNumber: PlayerNumber, durationMs: number): void {
    if (!this.isConcealedFromEnemies() || !this.tickService) return;
    const untilTick = this.tickService.currentTick + Math.ceil(durationMs / SimulationTickService.TICK_INTERVAL_MS);
    if ((this.revealDeadlines.get(playerNumber) ?? 0) >= untilTick) return;
    this.revealDeadlines.set(playerNumber, untilTick);
    this.emitVisibilityChanged();
  }

  isRevealedToPlayer(playerNumber: PlayerNumber): boolean {
    const currentTick = this.tickService?.currentTick ?? 0;
    for (const [casterPlayer, untilTick] of this.revealDeadlines) {
      if (untilTick > currentTick && arePlayersAllied(this.gameObject.scene, casterPlayer, playerNumber)) return true;
    }
    return false;
  }

  /** Captures save/load-safe trap state. */
  getData(): TrapComponentData {
    const data = this.machine.getData();
    if (this.revealDeadlines.size) {
      data.revealDeadlines = [...this.revealDeadlines]
        .sort(([left], [right]) => left - right)
        .map(([playerNumber, untilTick]) => ({ playerNumber, untilTick }));
    }
    return data;
  }

  /** Restores trap state from persisted or replicated actor data. */
  setData(data: Partial<TrapComponentData>): void {
    this.machine.setData(data);
    this.revealDeadlines.clear();
    for (const { playerNumber, untilTick } of data.revealDeadlines ?? []) {
      if (Number.isSafeInteger(playerNumber) && Number.isSafeInteger(untilTick) && untilTick > 0) {
        this.revealDeadlines.set(playerNumber, untilTick);
      }
    }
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

    this.tickService = getSceneService(this.gameObject.scene, SimulationTickService);
    this.tickSubscription = this.tickService?.tick$.subscribe((tick) => this.onSimulationTick(tick));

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

  private onSimulationTick(tick: number): void {
    if (this.destroyed || !isGameObjectActiveInActiveScene(this.gameObject)) return;
    if (!this.isConstructed()) return;

    if (this.machine.getState() === "expired") {
      this.removeTrapSilently();
      return;
    }

    const armed = this.machine.getState() === "armed";
    const actorIndex = armed ? getSceneService(this.gameObject.scene, ActorIndexSystem) : undefined;
    const tiles = actorIndex?.getActorFootprint(this.gameObject) ?? [];
    const victims = actorIndex ? this.findTriggerTargets(actorIndex, tiles) : [];
    const result = this.machine.step(SimulationTickService.TICK_INTERVAL_MS, victims.length > 0, this.hasSnow(tiles));

    if (result.stateChanged) {
      this.revealDeadlines.clear();
      this.emitStateAndVisibilityChanged();
    } else {
      this.expireReveals(tick);
    }
    this.updateRevealHighlight();
    if (result.triggeredNow) {
      this.applyTriggerEffects(victims);
    }
    if (result.expiredNow) {
      this.removeTrapSilently();
    }
  }

  private hasSnow(tiles: readonly Vector2Simple[]): boolean {
    if (this.trapDefinition.snowMeltGraceMs === undefined || !tiles.length) return true;
    const navigation = getSceneService(this.gameObject.scene, NavigationService);
    return !navigation || tiles.every((tile) => navigation.getTerrainTypeAtTile(tile) === TerrainType.Snow);
  }

  private expireReveals(tick: number): void {
    let expired = false;
    for (const [playerNumber, untilTick] of this.revealDeadlines) {
      if (tick >= untilTick) {
        this.revealDeadlines.delete(playerNumber);
        expired = true;
      }
    }
    if (expired) this.emitVisibilityChanged();
  }

  /**
   * Finds all living, uncontained enemy ground units (including siege engines and mobs)
   * currently overlapping the trap's tile(s), sorted deterministically by actor ID.
   */
  private findTriggerTargets(
    actorIndex: ActorIndexSystem,
    trapTiles: readonly Vector2Simple[]
  ): Phaser.GameObjects.GameObject[] {
    const victims = actorIndex.getEnemyActorsAtTiles(this.gameObject, trapTiles, (enemy) => {
      if (!getActorComponent(enemy, ActorTranslateComponent) || getActorComponent(enemy, FlyingComponent)) return false;
      if (isWaterUnit(enemy) || getActorComponent(enemy, ContainableComponent)?.isContained()) return false;
      const health = getActorComponent(enemy, HealthComponent);
      return !!health && !health.killed;
    });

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

    const visibility = getGameObjectVisibility(this.gameObject);
    if (this.trapDefinition.spikeTriggerSound && (!visibility || visibility.visible)) {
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
    this.emitVisibilityChanged();
  }

  private emitVisibilityChanged(): void {
    this.updateRevealHighlight();
    this.gameObject.scene?.events.emit(TRAP_VISIBILITY_CHANGED_EVENT, this.gameObject);
  }

  private updateRevealHighlight(): void {
    const scene = this.gameObject.scene;
    const trapOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    const visible = getGameObjectVisibility(this.gameObject)?.visible !== false;
    if (this.destroyed || !scene?.add?.graphics || !this.isConcealedFromEnemies() || trapOwner === undefined || !visible) {
      this.revealHighlight?.destroy();
      this.revealHighlight = undefined;
      return;
    }

    const localPlayer = getCurrentPlayerNumber(scene);
    const shouldHighlight =
      localPlayer !== undefined &&
      !arePlayersAllied(scene, trapOwner, localPlayer) &&
      this.isRevealedToPlayer(localPlayer);

    if (!shouldHighlight) {
      this.revealHighlight?.destroy();
      this.revealHighlight = undefined;
      return;
    }

    const pos = getGameObjectLogicalTransform(this.gameObject);
    if (!pos) return;

    if (!this.revealHighlight) {
      const graphics = scene.add.graphics();
      graphics.lineStyle(2, 0xffd489, 0.85);
      graphics.strokeEllipse(0, 0, 38, 19);
      graphics.fillStyle(0xffd489, 0.12);
      graphics.fillEllipse(0, 0, 38, 19);
      markGameObjectIgnoreSceneLighting(graphics);
      this.revealHighlight = graphics;
    }
    this.revealHighlight.setPosition(pos.x, pos.y).setDepth(pos.y + 1);
  }

  private destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.revealHighlight?.destroy();
    this.revealHighlight = undefined;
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
