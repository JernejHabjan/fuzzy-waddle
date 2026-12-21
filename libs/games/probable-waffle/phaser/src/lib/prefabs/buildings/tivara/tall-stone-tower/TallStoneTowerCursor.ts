import Phaser from "phaser";

export default class TallStoneTowerCursor extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 64,
      y ?? 267,
      texture || "factions",
      frame ?? "buildings/tivara/tall_stone_tower/tall_stone_tower.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon("0 40 64 8 128 40 124 267 64 296 4 267"),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.902);
  }
}
