import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import {
  type GateComponentData,
  type GateControlAction,
  type GateControlMode,
  type GateOrientation,
  type GateState,
  ProbableWaffleGameCommandTypes,
  type ProbableWafflePlayer
} from "@fuzzy-waddle/probable-waffle-protocol";
import { getPlayersFromScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import type { GateDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-definition";
import {
  getGateFootprintOffsets,
  getGatePillarOffsets,
  getNextGateOrientation
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-footprint";
import { GateStateMachine } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-state-machine";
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
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { ColliderComponent } from "../movement/collider-component";
import { MovementSystem } from "../../systems/movement.system";

/**
 * Runtime Phaser component for rotatable gates.
 *
 * Bridges the pure {@link GateStateMachine} to Phaser simulation ticks,
 * multiplayer {@link CommandBusService} commands, dynamic navigation blocking,
 * enemy proximity checks, unit push-out on close, and save/load persistence.
 */
export class GateComponent {
  static readonly StateChangedEvent = "gate-state-changed";

  private readonly machine: GateStateMachine;
  private tickSubscription?: Subscription;
  private commandSubscription?: Subscription;
  private wasConstructed = false;
  private initialized = false;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly gateDefinition: GateDefinition
  ) {
    this.machine = new GateStateMachine(gateDefinition);
    this.gameObject.on(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    onObjectReady(this.gameObject, this.init, this);
  }

  getOrientation(): GateOrientation {
    return this.machine.getOrientation();
  }

  setOrientation(orientation: GateOrientation): void {
    if (this.machine.getOrientation() === orientation) return;
    this.machine.setOrientation(orientation);
    this.gameObject.emit(GateComponent.StateChangedEvent, this.getData());
    if (this.initialized) {
      this.emitNavigationUpdate();
    }
  }

  rotateOrientation(): GateOrientation {
    const next = getNextGateOrientation(this.machine.getOrientation());
    this.setOrientation(next);
    return next;
  }

  getState(): GateState {
    return this.machine.getState();
  }

  getControlMode(): GateControlMode {
    return this.machine.getControlMode();
  }

  isPassable(): boolean {
    return this.isConstructed() && this.machine.isPassable();
  }

  getTransitionProgress(): number {
    return this.machine.getTransitionProgress();
  }

  /**
   * Returns all 3x1 diagonal tiles occupied by the gate footprint (for
   * placement validation, grid rendering, occupancy, and selection).
   */
  getFootprintTileOffsets(): readonly Vector2Simple[] {
    return getGateFootprintOffsets(this.machine.getOrientation());
  }

  /**
   * Returns the subset of footprint tiles that currently block ground movement.
   * When open and constructed, only the 2 outer pillars block; when closed,
   * closing, opening, or under construction, all 3 tiles block.
   */
  getBlockingTileOffsets(): readonly Vector2Simple[] {
    return this.isPassable()
      ? getGatePillarOffsets(this.machine.getOrientation())
      : getGateFootprintOffsets(this.machine.getOrientation());
  }

  applyCommand(action: GateControlAction): void {
    if (!this.isConstructed()) return;
    const result = this.machine.applyCommand(action);
    this.handleStepResult(result);
  }

  getData(): GateComponentData {
    return this.machine.getData();
  }

  setData(data: Partial<GateComponentData>): void {
    this.machine.setData(data);
    this.gameObject.emit(GateComponent.StateChangedEvent, this.getData());
    if (this.initialized) {
      this.emitNavigationUpdate();
    }
  }

  private init(): void {
    if (this.initialized || !this.gameObject.scene) return;
    this.initialized = true;
    this.wasConstructed = this.isConstructed();

    const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
    if (tickService) {
      this.tickSubscription = tickService.tick$.subscribe(() => this.onSimulationTick());
    }

    const commandBus = getSceneService(this.gameObject.scene, CommandBusService);
    if (commandBus) {
      this.commandSubscription = commandBus.command$.subscribe((cmd) => {
        if (cmd.type !== ProbableWaffleGameCommandTypes.GateControl) return;
        if (!isGameObjectActiveInActiveScene(this.gameObject)) return;
        const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
        if (!actorId || !cmd.actorIds.includes(actorId)) return;
        if (!this.isConstructed()) {
          commandBus.reportOutcome(cmd, "rejected", "invalid_target", [actorId]);
          return;
        }
        this.applyCommand(cmd.action);
        commandBus.reportOutcome(cmd, "completed", "applied", [actorId]);
      });
    }

    this.gameObject.emit(GateComponent.StateChangedEvent, this.getData());
    this.emitNavigationUpdate();
  }

  private handleActorDataChanged(): void {
    const constructed = this.isConstructed();
    if (constructed && !this.wasConstructed) {
      this.wasConstructed = true;
      this.emitNavigationUpdate();
      this.gameObject.emit(GateComponent.StateChangedEvent, this.getData());
    }
  }

  private onSimulationTick(): void {
    if (!isGameObjectActiveInActiveScene(this.gameObject)) return;
    if (!this.isConstructed()) return;

    const hasEnemyInRange = this.hasEnemyInDetectionRange();
    const result = this.machine.step(SimulationTickService.TICK_INTERVAL_MS, hasEnemyInRange);
    this.handleStepResult(result);
  }

  private handleStepResult(result: { stateChanged: boolean; passabilityChanged: boolean; closedNow: boolean }): void {
    if (result.closedNow) {
      this.pushUnitsOutOfDoorway();
    }
    if (result.passabilityChanged) {
      this.emitNavigationUpdate();
    }
    if (result.stateChanged || result.passabilityChanged) {
      this.gameObject.emit(GateComponent.StateChangedEvent, this.getData());
    }
  }

  private isConstructed(): boolean {
    const site = getActorComponent(this.gameObject, ConstructionSiteComponent);
    return !site || site.isFinished;
  }

  /**
   * Detects any living enemy actor (owned by a different team; ownerless actors
   * are ignored) within `detectRadiusTiles` of the gate's center tile.
   */
  private hasEnemyInDetectionRange(): boolean {
    const scene = this.gameObject.scene;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    if (!tilemap || !actorIndex) return false;

    const gateOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    if (gateOwner === undefined) return false;

    const gateCenter = getCenterTileCoordUnderObject(tilemap, this.gameObject);
    if (!gateCenter) return false;

    const teamByPlayer = this.buildTeamByPlayerMap(scene);
    const gateTeam = teamByPlayer.get(gateOwner);

    const radiusSq = this.gateDefinition.detectRadiusTiles * this.gateDefinition.detectRadiusTiles;
    const enemies = actorIndex.getEnemyCandidates(this.gameObject);
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      // Ignore static buildings; only mobile actors approaching the gate trigger auto-close.
      if (!getActorComponent(enemy, ActorTranslateComponent)) continue;
      const enemyOwner = getActorComponent(enemy, OwnerComponent)?.getOwner();
      if (enemyOwner === undefined) continue;
      const enemyTeam = teamByPlayer.get(enemyOwner);
      if (gateTeam !== undefined && enemyTeam !== undefined && gateTeam === enemyTeam) {
        continue;
      }
      const enemyTile = getCenterTileCoordUnderObject(tilemap, enemy);
      if (!enemyTile) continue;
      const dx = enemyTile.x - gateCenter.x;
      const dy = enemyTile.y - gateCenter.y;
      if (dx * dx + dy * dy <= radiusSq) {
        return true;
      }
    }
    return false;
  }

  private buildTeamByPlayerMap(scene: Phaser.Scene): Map<number, number> {
    const teamByPlayer = new Map<number, number>();
    const players = getPlayersFromScene<ProbableWafflePlayer>(scene);
    for (const player of players) {
      const playerNumber = player.playerNumber;
      const team = player.playerController?.data?.playerDefinition?.team;
      if (playerNumber !== undefined && team !== undefined) {
        teamByPlayer.set(playerNumber, team);
      }
    }
    return teamByPlayer;
  }

  /**
   * Immediately pushes any living ground unit standing inside the gate footprint
   * out to the nearest free navigable tile when the gate closes.
   */
  private pushUnitsOutOfDoorway(): void {
    const scene = this.gameObject.scene;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    const navigationService = getSceneService(scene, NavigationService);
    if (!tilemap || !actorIndex || !navigationService) return;

    const gateTiles = getTileCoordsUnderObject(tilemap, this.gameObject);
    const gateTileKeys = new Set(gateTiles.map((tile) => `${tile.x},${tile.y}`));
    const unitsToPush = new Set<Phaser.GameObjects.GameObject>();

    for (const tile of gateTiles) {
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
      const escapeTile = this.findNearestFreeTile(unitTile, gateTileKeys, navigationService, actorIndex, unit);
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

  private emitNavigationUpdate(): void {
    this.gameObject.scene?.events.emit(NavigationService.UpdateNavigationEvent);
  }

  private destroy(): void {
    this.gameObject.off(ActorDataChangedEvent, this.handleActorDataChanged, this);
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.commandSubscription?.unsubscribe();
    this.commandSubscription = undefined;
  }
}

registerDynamicFootprintComponent(GateComponent);
