import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { TrapComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import type { TrapDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/trap-definition";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { getActorComponent } from "../../../data/actor-component";
import {
  getGameObjectLogicalTransform,
  getGameObjectVisibility,
  isGameObjectActiveInActiveScene,
  onObjectReady
} from "../../../data/game-object-helper";
import { arePlayersAllied, getPlayerRelation } from "../../../data/player-relation";
import { getCurrentPlayerNumber } from "../../../data/scene-data";
import { getCenterTileCoordUnderObject } from "../../../library/tile-under-object";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { IsoHelper } from "../../../world/tilemap/iso-helper";
import { ConstructionSiteComponent } from "../construction/construction-site-component";
import { HealthComponent } from "../combat/components/health-component";
import { OwnerComponent } from "../owner-component";
import { VisionComponent } from "../vision-component";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { FlyingComponent } from "../movement/flying-component";
import { replaceMapTileWithTilesetTile } from "./trap-tile-replacement";
import type { TrapTriggeredEventPayload } from "./trap-triggered-event-payload";

export type { TrapTriggeredEventPayload } from "./trap-triggered-event-payload";

/**
 * Runtime Phaser component for single-use ground traps (e.g. Skaduwee Thin Ice Piranhas Trap).
 *
 * Armed traps remain hidden from enemies until an enemy ground unit steps onto their tile,
 * at which point the trap triggers deterministically on the fixed simulation tick:
 * replaces the underlying tile (if configured), deals burst damage, emits {@link TrapComponent.TriggeredEvent}
 * for presentation effects, and destroys the trap actor.
 */
export class TrapComponent {
  static readonly TriggeredEvent = "trap-triggered";

  private triggered = false;
  private initialized = false;
  private destroyed = false;
  private tickSubscription?: Subscription;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly trapDefinition: TrapDefinition
  ) {
    this.gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    onObjectReady(this.gameObject, this.init, this);
  }

  isArmed(): boolean {
    return !this.triggered && this.isConstructed();
  }

  isTriggered(): boolean {
    return this.triggered;
  }

  /**
   * Returns whether this trap should be concealed from `viewerPlayerNumber`
   * (Fog of War, minimap, AI observation, and enemy auto-targeting).
   */
  isHiddenFromPlayer(viewerPlayerNumber: PlayerNumber | undefined): boolean {
    if (!this.trapDefinition.hiddenFromEnemies || !this.isArmed()) return false;
    if (viewerPlayerNumber === undefined) return false;
    const owner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    if (owner === undefined) return false;
    return !arePlayersAllied(this.gameObject.scene, owner, viewerPlayerNumber);
  }

  getData(): TrapComponentData {
    return { triggered: this.triggered };
  }

  setData(data: Partial<TrapComponentData>): void {
    if (data.triggered !== undefined) {
      this.triggered = Boolean(data.triggered);
    }
  }

  private init(): void {
    if (this.initialized || this.destroyed || !this.gameObject.scene) return;
    this.initialized = true;

    this.syncLocalVisibility();

    const tickService = getSceneService(this.gameObject.scene, SimulationTickService);
    if (tickService) {
      this.tickSubscription = tickService.tick$.subscribe(() => this.onSimulationTick());
    }
  }

  private syncLocalVisibility(): void {
    const scene = this.gameObject.scene;
    if (!scene) return;
    if (scene instanceof BaseScene && scene.isSpectator) return;

    const currentPlayer = getCurrentPlayerNumber(scene);
    if (this.isHiddenFromPlayer(currentPlayer)) {
      const vision = getActorComponent(this.gameObject, VisionComponent);
      if (vision) vision.visibilityByCurrentPlayer = false;
      getGameObjectVisibility(this.gameObject)?.setVisible(false);
    }
  }

  private isConstructed(): boolean {
    const site = getActorComponent(this.gameObject, ConstructionSiteComponent);
    return !site || site.isFinished;
  }

  private onSimulationTick(): void {
    if (!isGameObjectActiveInActiveScene(this.gameObject)) return;
    if (!this.isArmed()) return;

    const scene = this.gameObject.scene;
    const tilemap = getSceneComponent(scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    if (!tilemap || !actorIndex) return;

    const trapOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    if (trapOwner === undefined) return;

    const trapTile = getCenterTileCoordUnderObject(tilemap, this.gameObject);
    if (!trapTile) return;

    const targets = this.findTriggeringEnemyGroundUnits(scene, tilemap, actorIndex, trapOwner, trapTile);
    if (targets.length === 0) return;

    this.trigger(tilemap, trapTile, targets);
  }

  private findTriggeringEnemyGroundUnits(
    scene: Phaser.Scene,
    tilemap: Phaser.Tilemaps.Tilemap,
    actorIndex: ActorIndexSystem,
    trapOwner: PlayerNumber,
    trapTile: Vector2Simple
  ): Phaser.GameObjects.GameObject[] {
    const radiusSq = this.trapDefinition.triggerRadiusTiles * this.trapDefinition.triggerRadiusTiles;
    const matched: Phaser.GameObjects.GameObject[] = [];

    for (const candidate of actorIndex.getEnemyCandidates(this.gameObject)) {
      if (!candidate.active || candidate.scene !== scene) continue;

      const translate = getActorComponent(candidate, ActorTranslateComponent);
      if (!translate) continue;
      if (translate.actorTranslateDefinition.movementTerrainType !== MovementTerrainType.Ground) continue;
      if (getActorComponent(candidate, FlyingComponent)) continue;

      const health = getActorComponent(candidate, HealthComponent);
      if (!health || health.killed) continue;

      const candidateOwner = getActorComponent(candidate, OwnerComponent)?.getOwner();
      if (getPlayerRelation(scene, trapOwner, candidateOwner) !== "enemy") continue;

      const candidateTile = getCenterTileCoordUnderObject(tilemap, candidate);
      if (!candidateTile) continue;

      const dx = candidateTile.x - trapTile.x;
      const dy = candidateTile.y - trapTile.y;
      if (dx * dx + dy * dy <= radiusSq) {
        matched.push(candidate);
      }
    }

    // Deterministic ordering across multiplayer peers before applying damage.
    matched.sort((a, b) => {
      const idA = getActorComponent(a, IdComponent)?.id ?? "";
      const idB = getActorComponent(b, IdComponent)?.id ?? "";
      return idA.localeCompare(idB);
    });
    return matched;
  }

  private trigger(
    tilemap: Phaser.Tilemaps.Tilemap,
    trapTile: Vector2Simple,
    targets: readonly Phaser.GameObjects.GameObject[]
  ): void {
    this.triggered = true;
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;

    const scene = this.gameObject.scene;
    let worldX = 0;
    let worldY = 0;
    try {
      const center = IsoHelper.isometricTileToWorldXY(scene, trapTile.x, trapTile.y);
      worldX = center.x;
      worldY = center.y;
    } catch {
      const fallback = getGameObjectLogicalTransform(this.gameObject);
      worldX = fallback?.x ?? 0;
      worldY = fallback?.y ?? 0;
    }

    const tileReplaced =
      this.trapDefinition.brokenTilesetName !== undefined && this.trapDefinition.brokenTileLocalId !== undefined
        ? replaceMapTileWithTilesetTile(
            tilemap,
            trapTile,
            this.trapDefinition.brokenTilesetName,
            this.trapDefinition.brokenTileLocalId
          )
        : false;

    const damagedActorIds: string[] = [];
    for (const target of targets) {
      const health = getActorComponent(target, HealthComponent);
      if (!health || health.killed) continue;
      health.takeDamage(this.trapDefinition.damage, this.trapDefinition.damageType, this.gameObject);
      const id = getActorComponent(target, IdComponent)?.id;
      if (id) damagedActorIds.push(id);
    }

    const payload: TrapTriggeredEventPayload = {
      tile: trapTile,
      worldX,
      worldY,
      tileReplaced,
      damagedActorIds
    };
    this.gameObject.emit(TrapComponent.TriggeredEvent, payload);

    if (this.gameObject.scene) {
      this.gameObject.destroy();
    }
  }

  private destroy(): void {
    this.destroyed = true;
    this.tickSubscription?.unsubscribe();
    this.tickSubscription = undefined;
    this.gameObject.off(HealthComponent.KilledEvent, this.destroy, this);
    this.gameObject.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
  }
}
