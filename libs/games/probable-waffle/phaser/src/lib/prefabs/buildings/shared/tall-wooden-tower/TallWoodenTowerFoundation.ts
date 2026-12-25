import Phaser from "phaser";

export default class TallWoodenTowerFoundation extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 64,
      y ?? 303,
      texture || "factions",
      frame ?? "buildings/shared/tall_wooden_tower/tall_wooden_tower_foundation.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon("11 288 64 265 119 288 119 308 64 328 11 308"),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.913);
  }
}
