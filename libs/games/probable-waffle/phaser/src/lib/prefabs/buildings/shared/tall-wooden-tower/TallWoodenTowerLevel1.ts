import Phaser from "phaser";

export default class TallWoodenTowerLevel1 extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(
      scene,
      x ?? 64,
      y ?? 303,
      texture || "factions",
      frame ?? "buildings/shared/tall_wooden_tower/tall_wooden_tower.png"
    );

    this.setInteractive(
      new Phaser.Geom.Polygon("8 100 64 68 120 100 120 302 64 332 8 302"),
      Phaser.Geom.Polygon.Contains
    );
    this.setOrigin(0.5, 0.913);
  }
}
