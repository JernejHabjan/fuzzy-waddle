import Phaser from "phaser";

export default class TallStoneTowerFoundation2 extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 64,
      y ?? 267,
      texture || "factions",
      frame ?? "buildings/tivara/tall_stone_tower/foundation/foundation_2.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon("4 174 64 140 124 174 124 269 64 296 4 269"),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.902);
  }
}
