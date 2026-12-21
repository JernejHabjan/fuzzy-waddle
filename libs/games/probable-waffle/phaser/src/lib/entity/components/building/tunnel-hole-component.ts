import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { TunnelHoleDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/tunnel-hole-definition";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../data/actor-component";
import { onObjectReady } from "../../../data/game-object-helper";
import { arePlayersAllied } from "../../../data/player-relation";
import { getVisibilityViewerPlayerNumber } from "../../../data/scene-data";
import { OwnerComponent } from "../owner-component";
import { SelectableComponent } from "../selectable-component";
import { HealthComponent } from "../combat/components/health-component";
import { ContainerComponent } from "./container-component";

/**
 * Marker component attached to BadgerTunnelHole actors so tunnel transport,
 * boarding, destruction, and hover/selection occupancy badge logic work cleanly.
 */
export class TunnelHoleComponent {
  readonly transitTileDurationMs: number;
  private destructionHandled = false;
  private hovered = false;
  private selected = false;
  private containerSub?: Subscription;
  private selectionSub?: Subscription;

  constructor(
    public readonly gameObject: Phaser.GameObjects.GameObject,
    definition?: TunnelHoleDefinition
  ) {
    this.transitTileDurationMs = definition?.transitTileDurationMs ?? 1040;
    if (typeof gameObject.scene?.time?.delayedCall === "function") {
      onObjectReady(gameObject, this.init, this);
    }
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
  }

  /** Marks destruction as handled by TunnelNetworkService so ContainerComponent does not double-unload. */
  markDestructionHandled(): boolean {
    if (this.destructionHandled) return false;
    this.destructionHandled = true;
    return true;
  }

  isDestructionHandled(): boolean {
    return this.destructionHandled;
  }

  private init(): void {
    const container = getActorComponent(this.gameObject, ContainerComponent);
    if (container) {
      this.containerSub = container.containerChanged.subscribe(() => this.refreshOccupancyBadge());
    }
    const selectable = getActorComponent(this.gameObject, SelectableComponent);
    if (selectable) {
      this.selected = selectable.getSelected();
      this.selectionSub = selectable.selectionChanged.subscribe((isSelected) => {
        this.selected = isSelected;
        this.refreshOccupancyBadge();
      });
    }
    this.gameObject.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, this.onPointerOver, this);
    this.gameObject.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, this.onPointerOut, this);
    this.refreshOccupancyBadge();
  }

  private onPointerOver(): void {
    this.hovered = true;
    this.refreshOccupancyBadge();
  }

  private onPointerOut(): void {
    this.hovered = false;
    this.refreshOccupancyBadge();
  }

  private refreshOccupancyBadge(): void {
    const target = this.gameObject as unknown as {
      setOccupancyBadge?: (count: number, capacity: number, visible: boolean) => void;
    };
    if (!target.setOccupancyBadge) return;

    const container = getActorComponent(this.gameObject, ContainerComponent);
    const count = container?.getContainedGameObjects().length ?? 0;
    const capacity = container?.containerDefinition.capacity ?? 0;

    let canView = true;
    if (this.gameObject.scene instanceof ProbableWaffleScene) {
      const viewerPlayer = getVisibilityViewerPlayerNumber(this.gameObject.scene);
      const holeOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
      if (viewerPlayer !== undefined && holeOwner !== undefined) {
        canView = arePlayersAllied(this.gameObject.scene, viewerPlayer, holeOwner);
      }
    }

    target.setOccupancyBadge(count, capacity, canView && (this.hovered || this.selected));
  }

  private destroy(): void {
    this.containerSub?.unsubscribe();
    this.selectionSub?.unsubscribe();
    this.gameObject.off(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, this.onPointerOver, this);
    this.gameObject.off(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, this.onPointerOut, this);
  }
}
