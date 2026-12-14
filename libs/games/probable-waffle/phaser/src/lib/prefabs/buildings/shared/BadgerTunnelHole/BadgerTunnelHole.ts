import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Interchangeable entrance/exit burrow hole belonging to an allied underground tunnel network.
 * Displays an earthen rim and dark burrow opening on the map.
 */
export default class BadgerTunnelHole extends Phaser.GameObjects.Container {
  override name = ObjectNames.BadgerTunnelHole;

  private readonly holeGraphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    this.holeGraphics = scene.add.graphics();
    this.drawBurrowHole();
    this.add(this.holeGraphics);

    this.setSize(56, 36);
    this.setInteractive(new Phaser.Geom.Ellipse(0, 0, 56, 36), Phaser.Geom.Ellipse.Contains);
  }

  private drawBurrowHole(): void {
    this.holeGraphics.clear();
    // Outer disturbed earth mound
    this.holeGraphics.fillStyle(0x6b4f35, 0.95);
    this.holeGraphics.fillEllipse(0, 2, 54, 30);
    // Inner dirt rim
    this.holeGraphics.lineStyle(2, 0x9c7a54, 0.9);
    this.holeGraphics.strokeEllipse(0, 2, 50, 26);
    // Dark tunnel opening
    this.holeGraphics.fillStyle(0x16110d, 0.96);
    this.holeGraphics.fillEllipse(0, 3, 34, 17);
  }
}
