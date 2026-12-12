import type Phaser from "phaser";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { SnappableComponentData } from "@fuzzy-waddle/probable-waffle-protocol";

/** Adapts a building's attachment rules to the construction preview. */
export class SnappableComponent {
  constructor(
    private readonly resolve: (
      tilemap: Phaser.Tilemaps.Tilemap,
      tile: Vector2Simple,
      player: PlayerNumber | undefined
    ) => { tile: Vector2Simple; data: SnappableComponentData } | undefined,
    private readonly validate: (
      tilemap: Phaser.Tilemaps.Tilemap,
      tile: Vector2Simple,
      player: PlayerNumber,
      data: SnappableComponentData
    ) => boolean,
    readonly getData: () => SnappableComponentData,
    readonly setData: (data: SnappableComponentData) => void
  ) {}

  snapPreview(tilemap: Phaser.Tilemaps.Tilemap, tile: Vector2Simple | undefined, player: PlayerNumber | undefined) {
    const snap = tile ? this.resolve(tilemap, tile, player) : undefined;
    this.setData(snap?.data ?? { targetActorId: undefined });
    return snap?.tile;
  }

  canPlaceAt(tilemap: Phaser.Tilemaps.Tilemap, tile: Vector2Simple, player: PlayerNumber | undefined): boolean {
    return player !== undefined && this.validate(tilemap, tile, player, this.getData());
  }
}
