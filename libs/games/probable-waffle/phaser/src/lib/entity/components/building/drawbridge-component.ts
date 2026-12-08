import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { ActorId, Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type {
  DrawbridgeComponentData,
  DrawbridgeSide,
  GateOrientation,
  GateState,
  ObjectNames
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { DrawbridgeDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/drawbridge-definition";
import {
  findDrawbridgeSlotAtTile,
  resolveDrawbridgeFrameIndex
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/drawbridge-attachment";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { getActorSystem } from "../../../data/actor-system";
import { ActorDataChangedEvent } from "../../../data/actor-data";
import {
  getGameObjectLogicalTransform,
  isGameObjectActiveInActiveScene,
  onObjectReady
} from "../../../data/game-object-helper";
import { getCenterTileCoordUnderObject, getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { registerDynamicFootprintComponent } from "../../../library/dynamic-footprint-registry";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { NavigationService } from "../../../world/services/navigation.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { NavigableComponent } from "../movement/navigable-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ColliderComponent } from "../movement/collider-component";
import { MovementSystem } from "../../systems/movement.system";
import { GateComponent } from "./gate-component";

const FOOTPRINT_OFFSETS: readonly Vector2Simple[] = [{ x: 0, y: 0 }];
const EMPTY_OFFSETS: readonly Vector2Simple[] = [];

/**
 * Runtime Phaser component for a drawbridge coupled to one side of a StoneGate.
 *
 * Synchronizes lift/lower animation frames and tile passability with its
 * attached gate's {@link GateComponent}, bridges over moat/water tiles when
 * lowered, pushes units off the deck when lifting, and self-destructs if its
 * attached gate is destroyed.
 */
export class DrawbridgeComponent {
  static readonly StateChangedEvent = "drawbridge-state-changed";

  private gateActorId?: ActorId;
  private side: DrawbridgeSide = "front";
  private orientation: GateOrientation = "bottomRight";
  private frameIndex: 1 | 2 | 3 | 4 | 5 = 1;
  private attachedGate?: Phaser.GameObjects.GameObject;
  private tickSubscription?: Subscription;
  private initialized = false;
  private wasPassable = false;
  private destroyed = false;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly drawbridgeDefinition: DrawbridgeDefinition
  ) {
    this.gameObject.on(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.gameObject.once(HealthComponent.KilledEvent, this.handleSelfDestroyed, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.handleSelfDestroyed, this);
    onObjectReady(this.gameObject, this.init, this);
  }

  getGateActorId(): ActorId | undefined {
    return this.gateActorId;
  }

  getSide(): DrawbridgeSide {
    return this.side;
  }

  getOrientation(): GateOrientation {
    return this.orientation;
  }

  getFrameIndex(): 1 | 2 | 3 | 4 | 5 {
    return this.frameIndex;
  }

  /**
   * Returns true when this drawbridge is finished and its attached gate is open
   * and passable, allowing ground units to cross (including over moat/water).
   */
  isLoweredPassable(): boolean {
    if (!this.isConstructed()) return false;
    const gateComponent = this.getAttachedGateComponent();
    return gateComponent ? gateComponent.isPassable() : false;
  }

  getFootprintTileOffsets(): readonly Vector2Simple[] {
    return FOOTPRINT_OFFSETS;
  }

  getBlockingTileOffsets(): readonly Vector2Simple[] {
    return this.isLoweredPassable() ? EMPTY_OFFSETS : FOOTPRINT_OFFSETS;
  }

  getData(): DrawbridgeComponentData {
    return {
      ...(this.gateActorId ? { gateActorId: this.gateActorId } : {}),
      side: this.side,
      orientation: this.orientation
    };
  }

  setData(data: Partial<DrawbridgeComponentData>): void {
    const previousGateId = this.gateActorId;
    if (data.gateActorId !== undefined) this.gateActorId = data.gateActorId;
    if (data.side) this.side = data.side;
    if (data.orientation) this.orientation = data.orientation;

    if (previousGateId !== this.gateActorId) {
      this.unbindFromGate();
    }
    if (this.initialized) {
      this.tryBindToGate();
      this.syncFromGateState(false);
    } else {
      this.gameObject.emit(DrawbridgeComponent.StateChangedEvent, this.getData());
    }
  }

  private init(): void {
    if (this.initialized || this.destroyed || !this.gameObject.scene) return;
    this.initialized = true;

    const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
    if (tickService) {
      this.tickSubscription = tickService.tick$.subscribe(() => this.onSimulationTick());
    }

    this.tryBindToGate();
    this.syncFromGateState(false);
  }

  private handleActorDataChanged(): void {
    if (this.destroyed) return;
    this.tryBindToGate();
    this.syncFromGateState(true);
  }

  private onSimulationTick(): void {
    if (this.destroyed || !isGameObjectActiveInActiveScene(this.gameObject)) return;

    if (!this.attachedGate && (this.gateActorId || !!getActorComponent(this.gameObject, ConstructionSiteComponent))) {
      this.tryBindToGate();
      if (this.attachedGate) {
        this.syncFromGateState(true);
      }
    }

    const gateComponent = this.getAttachedGateComponent();
    if (!gateComponent) return;

    const gateState = gateComponent.getState();
    if (gateState === "opening" || gateState === "closing") {
      this.updateFrameFromGate(gateState, gateComponent.getTransitionProgress());
    }
  }

  private tryBindToGate(): void {
    if (this.attachedGate || !this.gameObject.scene) return;
    if (!this.gateActorId) {
      this.tryAutoDiscoverAdjacentGate();
    }
    if (!this.gateActorId) return;
    const actorIndex = getSceneService(this.gameObject.scene, ActorIndexSystem);
    const gate = actorIndex?.getActorById(this.gateActorId);
    if (!gate || !gate.active) return;

    this.attachedGate = gate;
    const gateComponent = getActorComponent(gate, GateComponent);
    if (gateComponent) {
      this.orientation = gateComponent.getOrientation();
    }

    gate.on(GateComponent.StateChangedEvent, this.handleGateStateChanged, this);
    gate.once(HealthComponent.KilledEvent, this.handleAttachedGateDestroyed, this);
    gate.once(Phaser.GameObjects.Events.DESTROY, this.handleAttachedGateDestroyed, this);
  }

  /**
   * Resolves the adjacent StoneGate automatically for pre-placed scene drawbridges
   * that were authored in Phaser Editor without an explicit CONSTRUCT command.
   * Skips unplaced BuildingCursor previews (which lack ConstructionSiteComponent).
   */
  private tryAutoDiscoverAdjacentGate(): void {
    if (!this.gameObject.scene) return;
    if (!getActorComponent(this.gameObject, ConstructionSiteComponent)) return;

    const tilemap = getSceneComponent(this.gameObject.scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(this.gameObject.scene, ActorIndexSystem);
    if (!tilemap || !actorIndex || typeof actorIndex.getAllIdActors !== "function") return;

    const bridgeTile = getCenterTileCoordUnderObject(tilemap, this.gameObject);
    if (!bridgeTile) return;

    const selfOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    const allowedGateNames = this.drawbridgeDefinition.allowedGateNames;

    for (const actor of actorIndex.getAllIdActors()) {
      if (actor === this.gameObject || !actor.active) continue;
      if (getActorComponent(actor, HealthComponent)?.killed) continue;
      if (allowedGateNames.length > 0 && !allowedGateNames.includes(actor.name as ObjectNames)) continue;
      if (selfOwner !== undefined) {
        const gateOwner = getActorComponent(actor, OwnerComponent)?.getOwner();
        if (gateOwner !== undefined && gateOwner !== selfOwner) continue;
      }

      const gateComponent = getActorComponent(actor, GateComponent);
      const gateId = getActorComponent(actor, IdComponent)?.id;
      if (!gateComponent || !gateId) continue;

      const gateTile = getCenterTileCoordUnderObject(tilemap, actor);
      if (!gateTile) continue;

      const slot = findDrawbridgeSlotAtTile(gateTile, gateComponent.getOrientation(), bridgeTile);
      if (!slot) continue;

      this.gateActorId = gateId;
      this.side = slot.side;
      this.orientation = slot.orientation;
      return;
    }
  }

  private unbindFromGate(): void {
    if (!this.attachedGate) return;
    this.attachedGate.off(GateComponent.StateChangedEvent, this.handleGateStateChanged, this);
    this.attachedGate.off(HealthComponent.KilledEvent, this.handleAttachedGateDestroyed, this);
    this.attachedGate.off(Phaser.GameObjects.Events.DESTROY, this.handleAttachedGateDestroyed, this);
    this.attachedGate = undefined;
  }

  private handleGateStateChanged(): void {
    if (this.destroyed) return;
    this.syncFromGateState(true);
  }

  private handleAttachedGateDestroyed(): void {
    if (this.destroyed) return;
    this.unbindFromGate();
    const healthComponent = getActorComponent(this.gameObject, HealthComponent);
    if (healthComponent && !healthComponent.killed) {
      healthComponent.killActor();
      return;
    }
    if (this.gameObject.active) {
      this.gameObject.destroy();
    }
  }

  private syncFromGateState(emitNavUpdateOnChange: boolean): void {
    const gateComponent = this.getAttachedGateComponent();
    if (gateComponent) {
      this.orientation = gateComponent.getOrientation();
      this.frameIndex = resolveDrawbridgeFrameIndex(
        gateComponent.getState(),
        gateComponent.getTransitionProgress()
      );
    } else {
      // Unbound preview cursor stays lowered so the player sees the deck layout.
      this.frameIndex = this.gateActorId ? 5 : 1;
    }

    const nextPassable = this.isLoweredPassable();
    const passabilityChanged = nextPassable !== this.wasPassable;
    const raisedNow = this.wasPassable && !nextPassable;
    this.wasPassable = nextPassable;

    const navigableComponent = getActorComponent(this.gameObject, NavigableComponent);
    navigableComponent?.setActive(nextPassable);

    if (raisedNow) {
      this.pushUnitsOffDrawbridge();
    }

    if (emitNavUpdateOnChange && passabilityChanged) {
      this.gameObject.scene?.events.emit(NavigationService.UpdateNavigationEvent);
    }

    this.gameObject.emit(DrawbridgeComponent.StateChangedEvent, this.getData());
  }

  private updateFrameFromGate(state: GateState, progress: number): void {
    const nextFrame = resolveDrawbridgeFrameIndex(state, progress);
    if (nextFrame === this.frameIndex) return;
    this.frameIndex = nextFrame;
    this.gameObject.emit(DrawbridgeComponent.StateChangedEvent, this.getData());
  }

  private getAttachedGateComponent(): GateComponent | undefined {
    if (!this.attachedGate || !this.attachedGate.active) return undefined;
    if (getActorComponent(this.attachedGate, HealthComponent)?.killed) return undefined;
    return getActorComponent(this.attachedGate, GateComponent);
  }

  private isConstructed(): boolean {
    const site = getActorComponent(this.gameObject, ConstructionSiteComponent);
    return !site || site.isFinished;
  }

  private pushUnitsOffDrawbridge(): void {
    const scene = this.gameObject.scene;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    const navigationService = getSceneService(scene, NavigationService);
    if (!tilemap || !actorIndex || !navigationService) return;

    const bridgeTiles = getTileCoordsUnderObject(tilemap, this.gameObject);
    const excludedKeys = new Set(bridgeTiles.map((tile) => `${tile.x},${tile.y}`));
    const unitsToPush = new Set<Phaser.GameObjects.GameObject>();

    for (const tile of bridgeTiles) {
      for (const actor of actorIndex.getActorsAtTile(tile)) {
        if (actor === this.gameObject || !actor.active) continue;
        if (getActorComponent(actor, HealthComponent)?.killed) continue;
        if (!getActorComponent(actor, ActorTranslateComponent)) continue;
        if (getActorComponent(actor, FlyingComponent)) continue;
        unitsToPush.add(actor);
      }
    }

    for (const unit of unitsToPush) {
      const unitTile = getCenterTileCoordUnderObject(tilemap, unit);
      if (!unitTile) continue;
      const escapeTile = this.findNearestFreeTile(unitTile, excludedKeys, navigationService, actorIndex, unit);
      if (!escapeTile) continue;

      const worldPos = IsoHelper.isometricTileToWorldXY(scene, escapeTile.x, escapeTile.y);
      const currentZ = getGameObjectLogicalTransform(unit)?.z ?? 0;
      const targetWorld: Vector3Simple = { x: worldPos.x, y: worldPos.y, z: currentZ };
      const movementSystem = getActorSystem(unit, MovementSystem);
      movementSystem?.cancelMovement();
      movementSystem?.instantlyMoveToWorldCoordinates(targetWorld);
    }
  }

  private findNearestFreeTile(
    origin: Vector2Simple,
    excludedTileKeys: Set<string>,
    navigationService: NavigationService,
    actorIndex: ActorIndexSystem,
    movingUnit: Phaser.GameObjects.GameObject
  ): Vector2Simple | undefined {
    const maxRadius = 6;
    for (let distance = 1; distance <= maxRadius; distance++) {
      for (let dx = -distance; dx <= distance; dx++) {
        for (let dy = -distance; dy <= distance; dy++) {
          if (Math.abs(dx) !== distance && Math.abs(dy) !== distance) continue;
          const candidate = { x: origin.x + dx, y: origin.y + dy };
          if (excludedTileKeys.has(`${candidate.x},${candidate.y}`)) continue;
          if (!navigationService.isTileNavigable(candidate)) continue;
          const blockingActor = actorIndex
            .getActorsAtTile(candidate)
            .some(
              (other) =>
                other !== movingUnit &&
                other !== this.gameObject &&
                getActorComponent(other, ColliderComponent)?.colliderDefinition?.enabled
            );
          if (!blockingActor) {
            return candidate;
          }
        }
      }
    }
    return undefined;
  }

  private handleSelfDestroyed(): void {
    if (this.destroyed) return;
    const wasPassable = this.wasPassable;
    this.destroyed = true;
    this.wasPassable = false;
    this.unbindFromGate();
    this.gameObject.off(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;

    getActorComponent(this.gameObject, NavigableComponent)?.setActive(false);
    if (wasPassable) {
      this.pushUnitsOffDrawbridge();
    }
    if (this.gameObject.scene?.sys?.isActive?.()) {
      this.gameObject.scene.events.emit(NavigationService.UpdateNavigationEvent);
    }
  }
}

registerDynamicFootprintComponent(DrawbridgeComponent);
