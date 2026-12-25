import Phaser from "phaser";
import { getActorComponent } from "../../../../data/actor-component";
import {
  getGameObjectCurrentTile,
  getGameObjectRenderedTransform,
  onObjectReady
} from "../../../../data/game-object-helper";
import { HealingComponent } from "../../../../entity/components/combat/components/healing-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { getSceneComponent } from "../../../../world/services/scene-component-helpers";
import { FogOfWarComponent } from "../../../../world/tilemap/fog-of-war.component";
import { IsoHelper } from "../../../../world/tilemap/iso-helper";
import { MAP_RENDER_DEPTH } from "../../../../world/tilemap/tilemap.component";

/** Draws the ground-space healing area and fades the visuals independently of actor removal. */
export class HealingTotemPresentation {
  private aura?: Phaser.GameObjects.Graphics;

  constructor(
    private readonly totem: Phaser.GameObjects.Container,
    private readonly sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite
  ) {
    totem.once(HealthComponent.KilledEvent, this.fade, this);
    totem.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    onObjectReady(totem, this.init, this);
  }

  private init(): void {
    if (getActorComponent(this.totem, HealthComponent)?.alive === false) return;
    this.totem.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.updateAura, this);
    this.updateAura();
  }

  private updateAura(): void {
    if (this.totem.visible) this.aura ??= this.createAura();
    this.aura?.setVisible(this.totem.visible);
  }

  private createAura(): Phaser.GameObjects.Graphics | undefined {
    const scene = this.totem.scene;
    const tile = getGameObjectCurrentTile(this.totem);
    const range = getActorComponent(this.totem, HealingComponent)?.getHealRange();
    if (!tile || range === undefined) return;

    const center = IsoHelper.isometricTileToWorldXY(scene, tile.x, tile.y);
    const xStep = IsoHelper.isometricTileToWorldXY(scene, tile.x + 1, tile.y);
    const yStep = IsoHelper.isometricTileToWorldXY(scene, tile.x, tile.y + 1);
    // Healing compares floored tile distances, so the ground boundary is just inside the next distance.
    const diameter = 2 * (range + 1);
    const width = diameter * Math.hypot(xStep.x - center.x, yStep.x - center.x);
    const height = diameter * Math.hypot(xStep.y - center.y, yStep.y - center.y);
    const aura = scene.add.graphics({ x: center.x, y: center.y });
    aura.setDepth(MAP_RENDER_DEPTH.fog + 1);
    aura.fillStyle(0x55efac, 0.1).fillEllipse(0, 0, width, height);
    aura.lineStyle(3, 0x104634, 0.65).strokeEllipse(0, 0, width, height, 96);
    aura.lineStyle(1.5, 0x8fffd0, 0.85).strokeEllipse(0, 0, width, height, 96);
    return aura;
  }

  private fade(): void {
    const scene = this.totem.scene;
    const tile = getGameObjectCurrentTile(this.totem);
    const fog = getSceneComponent(scene, FogOfWarComponent);
    const isInSight = () => !!tile && (fog?.getTileVisibility(tile.x, tile.y) ?? "visible") === "visible";
    const aura = this.aura;
    const position = getGameObjectRenderedTransform(this.totem);
    if (!aura?.visible || !position || !isInSight()) {
      this.destroy();
      return;
    }

    // Transfer the ring to the cosmetic tween. Destroying the actor can now remove gameplay immediately.
    this.aura = undefined;
    this.destroy();
    const afterimage = scene.add
      .image(
        position.x + (this.sprite.x ?? 0) * this.totem.scaleX,
        position.y + (this.sprite.y ?? 0) * this.totem.scaleY,
        this.sprite.texture.key,
        this.sprite.frame.name
      )
      .setOrigin(this.sprite.originX, this.sprite.originY)
      .setScale(this.totem.scaleX * this.sprite.scaleX, this.totem.scaleY * this.sprite.scaleY)
      .setDepth(this.totem.depth);
    scene.tweens.add({
      targets: [afterimage, aura],
      alpha: 0,
      duration: 700,
      onUpdate: () => {
        const visible = isInSight();
        afterimage.setVisible(visible);
        aura.setVisible(visible);
      },
      onComplete: () => {
        afterimage.destroy();
        aura.destroy();
      }
    });
  }

  private destroy(): void {
    this.totem.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.updateAura, this);
    this.aura?.destroy();
    this.aura = undefined;
  }
}
