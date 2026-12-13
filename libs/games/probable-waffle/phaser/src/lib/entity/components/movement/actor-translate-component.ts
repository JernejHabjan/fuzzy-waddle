import Phaser from "phaser";
import { Observable, Subject } from "rxjs";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getGameObjectDirectionBetweenTiles } from "../../systems/movement.system";
import {
  getGameObjectLogicalTransform,
  getGameObjectRenderedTransform,
  onObjectReady
} from "../../../data/game-object-helper";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { NavigationService } from "../../../world/services/navigation.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../data/actor-component";
import { RepresentableComponent } from "../representable-component";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";
// prettier-ignore
import type { ActorTranslateDefinition } from
  "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/actor-translate-definition";

export class ActorTranslateComponent {
  private _actorMovedLogicalPosition: Subject<Vector3Simple> = new Subject<Vector3Simple>();
  currentDirection?: IsoDirection;
  onDirectionChanged: Subject<IsoDirection> = new Subject<IsoDirection>();
  private representableComponent?: RepresentableComponent;
  private actorIndexSystem?: ActorIndexSystem;
  private tilemapComponent?: TilemapComponent;
  private lastReportedTileX?: number;
  private lastReportedTileY?: number;
  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly actorTranslateDefinition: ActorTranslateDefinition
  ) {
    onObjectReady(gameObject, this.init, this);
  }
  init() {
    this.representableComponent = getActorComponent(this.gameObject, RepresentableComponent);
  }
  get renderedTransform(): Vector2Simple {
    const transform = getGameObjectRenderedTransform(this.gameObject);
    if (!transform) return { x: 0, y: 0 };
    return { x: transform.x, y: transform.y };
  }

  get actorMovedLogicalPosition(): Observable<Vector3Simple> {
    return this._actorMovedLogicalPosition.asObservable();
  }

  updateDirection(newTileWorldXY: Vector2Simple) {
    const transform = getGameObjectLogicalTransform(this.gameObject);
    if (!transform) return;
    const newDirection = getGameObjectDirectionBetweenTiles(transform, newTileWorldXY);
    if (this.currentDirection === newDirection) return;
    this.directionChanged(newDirection);
  }

  turnTowardsGameObject(targetGameObject: Phaser.GameObjects.GameObject) {
    const transform = getGameObjectLogicalTransform(this.gameObject);
    if (!transform) return;
    const targetTransform = getGameObjectLogicalTransform(targetGameObject);
    if (!targetTransform) return;
    this.turnTowardsPosition({ x: targetTransform.x, y: targetTransform.y });
  }

  turnTowardsPosition(targetWorldXY: Vector2Simple) {
    const transform = getGameObjectLogicalTransform(this.gameObject);
    if (!transform) return;
    const newDirection = getGameObjectDirectionBetweenTiles(transform, targetWorldXY);
    this.directionChanged(newDirection);
  }

  turnTowardsTile(targetTileXY: Vector2Simple) {
    const navigationService = getSceneService(this.gameObject.scene, NavigationService);
    if (!navigationService) return;
    const tileWorldXY = navigationService.getTileWorldCenter(targetTileXY);
    if (!tileWorldXY) return;
    this.turnTowardsPosition(tileWorldXY);
  }

  private directionChanged(newDirection: IsoDirection | undefined) {
    if (!newDirection) newDirection = "south";
    this.currentDirection = newDirection;
    this.onDirectionChanged.next(newDirection);
  }

  /**
   * This should be called by movement system - action to move actor to position is broadcast to all players in the game.
   * This is to update all listeners in clients world about small movement changes - not to broadcast this across network
   */
  moveActorToLogicalPosition(logicalPosition: Vector3Simple) {
    // A spawn rally can start before the scheduled ready callback; its live transform is already authoritative.
    this.representableComponent ??= getActorComponent(this.gameObject, RepresentableComponent);
    // Update the live transform before notifying listeners so attached UI (health bars, selection rings, etc.)
    // reads the new rendered bounds and depth instead of lagging at the previous position.
    if (this.representableComponent) {
      this.representableComponent.logicalWorldTransform = logicalPosition;
    }
    this._actorMovedLogicalPosition.next(logicalPosition);
    this.notifyTileCrossingIfChanged(logicalPosition);
  }

  /**
   * Reports logical tile crossings to {@link ActorIndexSystem} using the same origin formula as
   * `getTileCoordsUnderObject` without allocating per-frame objects while staying inside the same tile.
   */
  private notifyTileCrossingIfChanged(logicalPosition: Vector3Simple): void {
    const scene = this.gameObject.scene;
    if (!(scene instanceof ProbableWaffleScene)) return;
    this.actorIndexSystem ??= getSceneService(scene, ActorIndexSystem);
    this.tilemapComponent ??= getSceneComponent(scene, TilemapComponent);
    if (!this.actorIndexSystem || !this.tilemapComponent) return;

    const representableDef = this.representableComponent?.representableDefinition;
    const originOffsetX = representableDef ? representableDef.width * (0.5 - representableDef.origin.x) : 0;
    const tile = this.tilemapComponent.tilemap.getTileAtWorldXY(
      logicalPosition.x + originOffsetX,
      logicalPosition.y + 32
    );
    if (!tile) return;
    if (tile.x === this.lastReportedTileX && tile.y === this.lastReportedTileY) return;

    this.lastReportedTileX = tile.x;
    this.lastReportedTileY = tile.y;
    this.actorIndexSystem.notifyActorMoved(this.gameObject, { x: tile.x, y: tile.y });
  }
}
