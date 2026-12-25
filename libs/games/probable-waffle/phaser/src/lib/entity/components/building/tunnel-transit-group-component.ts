import Phaser from "phaser";
import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { TunnelTransitGroupDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/tunnel-transit-group-definition";
import type { OrderType } from "../../../ai/order-type";
import type TunnelTransitGroup from "../../../prefabs/characters/shared/TunnelTransitGroup/TunnelTransitGroup";
import { getActorComponent } from "../../../data/actor-component";
import { OwnerComponent } from "../owner-component";
import { arePlayersAllied } from "../../../data/player-relation";
import { getVisibilityViewerPlayerNumber } from "../../../data/scene-data";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { registerEnemyConcealedComponent } from "./trap-visibility.helper";

export interface TunnelTransitPendingSurfaceOrder {
  orderType: OrderType;
  tileVec3: Vector3Simple;
  targetObjectId?: string;
}

/**
 * Component attached to TunnelTransitGroup actors representing a selectable group
 * of allied units currently moving underground between tunnel holes.
 */
export class TunnelTransitGroupComponent {
  readonly tileMoveDurationMs: number;
  private readonly passengers = new Set<Phaser.GameObjects.GameObject>();
  targetHoleId = "";
  pathTiles: Vector2Simple[] = [];
  currentPathIndex = 0;
  elapsedTileMs = 0;
  allowOverflowEject = false;
  spawnedAtTick = -1;
  sourceHoleId = "";
  pendingSurfaceOrder?: TunnelTransitPendingSurfaceOrder;

  constructor(
    public readonly gameObject: Phaser.GameObjects.GameObject,
    definition?: TunnelTransitGroupDefinition
  ) {
    this.tileMoveDurationMs = definition?.tileMoveDurationMs ?? 1040;
  }

  addPassenger(unit: Phaser.GameObjects.GameObject): void {
    this.passengers.add(unit);
    this.syncVisualCount();
  }

  removePassenger(unit: Phaser.GameObjects.GameObject): void {
    this.passengers.delete(unit);
    this.syncVisualCount();
  }

  getPassengers(): Phaser.GameObjects.GameObject[] {
    return Array.from(this.passengers).filter((unit) => unit.active);
  }

  getPassengerCount(): number {
    return this.getPassengers().length;
  }

  clearPassengers(): void {
    this.passengers.clear();
    this.syncVisualCount();
  }

  getCurrentTile(): Vector2Simple | undefined {
    if (this.pathTiles.length === 0) return undefined;
    const clampedIndex = Math.min(this.currentPathIndex, this.pathTiles.length - 1);
    return this.pathTiles[clampedIndex];
  }

  syncVisualCount(): void {
    const marker = this.gameObject as unknown as Partial<TunnelTransitGroup>;
    if (typeof marker.setPassengerCount === "function") {
      marker.setPassengerCount(this.getPassengerCount());
    }
  }

  /** Underground transit groups are visible only to their owner and allied players. */
  syncLocalVisibility(): void {
    const scene = this.gameObject.scene;
    if (!(scene instanceof BaseScene)) return;
    const viewer = getVisibilityViewerPlayerNumber(scene);
    const owner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    const visible = viewer === undefined || owner === undefined ? true : arePlayersAllied(scene, viewer, owner);
    const visibleObj = this.gameObject as unknown as { setVisible?: (value: boolean) => void };
    visibleObj.setVisible?.(visible);
  }
}

registerEnemyConcealedComponent(TunnelTransitGroupComponent);
