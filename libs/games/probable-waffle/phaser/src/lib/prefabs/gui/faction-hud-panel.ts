import type Phaser from "phaser";
import type { HudFactionSkin } from "./hud-faction-skin";

/** Mounts artwork in the prefab's existing local rectangle, below its content and above its pointer blocker. */
export class FactionHudPanel {
  private artwork?: Phaser.GameObjects.Image;
  private pointerBlocker?: Phaser.GameObjects.Zone;
  private content?: Phaser.GameObjects.Container;
  private contentScale = 1;

  constructor(
    private readonly panel: Phaser.GameObjects.Container,
    private readonly backdrop: Phaser.GameObjects.NineSlice,
    private readonly role: "minimap" | "details" | "actions",
    private readonly border?: Phaser.GameObjects.NineSlice
  ) {}

  /** Groups the live controls so the faction inset scales their visuals and hit areas together. */
  fitContent(children: Phaser.GameObjects.GameObject[], scale: number): void {
    this.content = this.panel.scene.add.container();
    this.panel.remove(children);
    this.content.add(children);
    this.panel.add(this.content);
    this.contentScale = scale;
  }

  /** Reports whether custom artwork is drawable so callers can match their foreground contrast. */
  setSkin(skin: HudFactionSkin | undefined): boolean {
    // TODO(#951): Replace the placeholder textures with final faction HUD artwork.
    const texture = skin ? `hud-${skin}-${this.role}` : undefined;
    if (!texture || !this.panel.scene.textures.exists(texture)) {
      if (this.artwork) this.setArtworkVisible(false);
      return false;
    }

    const surface = this.border ?? this.backdrop;
    if (!this.artwork) {
      this.artwork = this.panel.scene.add.image(surface.x, surface.y, texture).setOrigin(surface.originX, surface.originY);
      this.panel.addAt(this.artwork, this.panel.getIndex(surface) + 1);

      // Input ignores invisible objects. Keep the authored backdrop hit area when its art is hidden.
      const { x, y, originX, originY, displayWidth, displayHeight } = this.backdrop;
      this.pointerBlocker = this.panel.scene.add.zone(x, y, displayWidth, displayHeight).setOrigin(originX, originY);
      this.pointerBlocker.setInteractive();
      this.panel.addAt(this.pointerBlocker, this.panel.getIndex(this.backdrop) + 1);
    } else if (this.artwork.texture.key !== texture) {
      this.artwork.setTexture(texture);
    }
    this.artwork.setDisplaySize(surface.displayWidth, surface.displayHeight);
    this.setArtworkVisible(true);
    return true;
  }

  private setArtworkVisible(visible: boolean): void {
    this.artwork?.setVisible(visible);
    this.pointerBlocker?.setVisible(visible);
    this.backdrop.setVisible(!visible);
    this.border?.setVisible(!visible);
    if (this.content) {
      const surface = this.border ?? this.backdrop;
      const scale = visible ? this.contentScale : 1;
      const centerX = surface.x + (0.5 - surface.originX) * surface.displayWidth;
      const centerY = surface.y + (0.5 - surface.originY) * surface.displayHeight;
      this.content.setScale(scale).setPosition(centerX * (1 - scale), centerY * (1 - scale));
    }
  }
}
