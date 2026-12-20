import Phaser from "phaser";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

/**
 * Playable tunneling badger unit that reuses the Badger animations and atlas frames
 * to dig linked tunnel entrances/exits for allied ground transport.
 */
export default class TunnelingBadger extends Phaser.GameObjects.Sprite {
  override name = ObjectNames.TunnelingBadger;

  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 0, y ?? 0, texture || "animals_2", frame ?? "badger/idle/se/00.png");

    this.setInteractive(new Phaser.Geom.Ellipse(21, 16, 42, 32), Phaser.Geom.Ellipse.Contains);
    this.scaleX = 1.5;
    this.scaleY = 1.5;
    this.setOrigin(0.5, 0.5801426545255413);
    if (scene.anims?.exists("badger/idle/se")) {
      this.play("badger/idle/se");
    }
  }
}
