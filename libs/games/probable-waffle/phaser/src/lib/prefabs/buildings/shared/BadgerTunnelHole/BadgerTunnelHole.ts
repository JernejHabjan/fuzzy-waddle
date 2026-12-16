import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Interchangeable entrance/exit burrow hole belonging to an allied underground tunnel network.
 * Displays an earthen rim and dark burrow opening on the map.
 */
export default class BadgerTunnelHole extends Phaser.GameObjects.Container {
  override name = ObjectNames.BadgerTunnelHole;

  private readonly holeGraphics: Phaser.GameObjects.Graphics;
  private readonly badgeGraphics: Phaser.GameObjects.Graphics;
  private readonly badgeLabel: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    this.holeGraphics = scene.add.graphics();
    this.drawBurrowHole();
    this.add(this.holeGraphics);

    this.badgeGraphics = scene.add.graphics();
    this.badgeLabel = scene.add
      .text(0, 2, "0/8", {
        fontSize: "12px",
        fontStyle: "bold",
        color: "#fff4d6",
        stroke: "#1c140d",
        strokeThickness: 3
      })
      .setOrigin(0.5, 0.5);
    this.badgeGraphics.setVisible(false);
    this.badgeLabel.setVisible(false);
    this.add([this.badgeGraphics, this.badgeLabel]);

    this.setInteractive(new Phaser.Geom.Ellipse(0, 0, 56, 36), Phaser.Geom.Ellipse.Contains);
  }

  setOccupancyBadge(count: number, capacity: number, visible: boolean): void {
    this.badgeLabel.setText(`${count}/${capacity}`);
    this.badgeGraphics.clear();
    if (visible) {
      const w = Math.max(30, this.badgeLabel.width + 10);
      const h = 18;
      this.badgeGraphics.fillStyle(0x241910, 0.88);
      this.badgeGraphics.fillRoundedRect(-w / 2, 2 - h / 2, w, h, 6);
      this.badgeGraphics.lineStyle(1, 0xd99b43, 0.95);
      this.badgeGraphics.strokeRoundedRect(-w / 2, 2 - h / 2, w, h, 6);
    }
    this.badgeGraphics.setVisible(visible);
    this.badgeLabel.setVisible(visible);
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
