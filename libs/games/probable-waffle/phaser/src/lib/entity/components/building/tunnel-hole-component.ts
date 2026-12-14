import type Phaser from "phaser";
import type { TunnelHoleDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/tunnel-hole-definition";

/**
 * Marker component attached to BadgerTunnelHole actors so tunnel transport,
 * boarding, and destruction logic can identify tunnel entrances/exits cleanly.
 */
export class TunnelHoleComponent {
  readonly transitTileDurationMs: number;
  private destructionHandled = false;

  constructor(
    public readonly gameObject: Phaser.GameObjects.GameObject,
    definition?: TunnelHoleDefinition
  ) {
    this.transitTileDurationMs = definition?.transitTileDurationMs ?? 260;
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
}
