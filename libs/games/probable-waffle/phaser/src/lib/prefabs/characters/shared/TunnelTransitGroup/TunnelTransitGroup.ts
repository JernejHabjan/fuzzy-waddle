import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Selectable underground marker representing a group of units currently traversing
 * the badger tunnel network. Visible only to owner and allies.
 */
export default class TunnelTransitGroup extends Phaser.GameObjects.Container {
  override name = ObjectNames.TunnelTransitGroup;

  private readonly circleGraphics: Phaser.GameObjects.Graphics;
  private readonly countLabel: Phaser.GameObjects.Text;
  private passengerCount = 0;

  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    this.circleGraphics = scene.add.graphics();
    this.countLabel = scene.add
      .text(0, 0, "0", {
        fontSize: "13px",
        fontStyle: "bold",
        color: "#fff4d6",
        stroke: "#241910",
        strokeThickness: 3
      })
      .setOrigin(0.5, 0.5);

    this.drawMarker();
    this.add([this.circleGraphics, this.countLabel]);

    this.setSize(34, 34);
    this.setInteractive(new Phaser.Geom.Circle(0, 0, 17), Phaser.Geom.Circle.Contains);
  }

  setPassengerCount(count: number): void {
    this.passengerCount = Math.max(0, count);
    this.countLabel.setText(String(this.passengerCount));
    this.drawMarker();
  }

  private drawMarker(): void {
    this.circleGraphics.clear();
    // Subtle translucent outer halo
    this.circleGraphics.fillStyle(0xd99b43, 0.24);
    this.circleGraphics.fillCircle(0, 0, 16);
    // Core underground circle badge
    this.circleGraphics.fillStyle(0x4a3420, 0.85);
    this.circleGraphics.fillCircle(0, 0, 12);
    this.circleGraphics.lineStyle(2, 0xf2c166, 0.95);
    this.circleGraphics.strokeCircle(0, 0, 12);
  }
}
