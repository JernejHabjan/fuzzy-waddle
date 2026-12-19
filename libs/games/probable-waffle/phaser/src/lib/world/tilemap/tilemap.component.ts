import Phaser from "phaser";

/** Fixed depths below the world objects sorted by their ground Y. */
export const MAP_RENDER_DEPTH = { backdrop: -1000, terrain: -999, fog: -998 } as const;

export class TilemapComponent {
  static tileWidth = 64;
  constructor(public readonly tilemap: Phaser.Tilemaps.Tilemap) {
    for (const layer of tilemap.layers) {
      layer.tilemapLayer?.setDepth(MAP_RENDER_DEPTH.terrain);
    }
  }

  get data(): Phaser.Tilemaps.Tile[][] {
    const firstLayer = this.tilemap.layers[0];
    if (!firstLayer) {
      throw new Error("Tilemap has no layers");
    }
    return firstLayer.data;
  }
}
