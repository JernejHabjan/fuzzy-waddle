import Phaser from "phaser";
import type { Subscription } from "rxjs";
import type { IsoDirection } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/iso-directions";
import { onObjectReady } from "../../../../data/game-object-helper";
import { getActorComponent } from "../../../../data/actor-component";
import { ActorTranslateComponent } from "../../../../entity/components/movement/actor-translate-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { markGameObjectAmbientResponsive } from "../../../../world/services/lighting/lighting-game-object-meta";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { SceneLightingService } from "../../../../world/services/lighting/scene-lighting.service";
import {
  ALCHEMIST_CARPET_DEFAULT_FRAME,
  ALCHEMIST_CARPET_TEXTURE_KEY,
  resolveAlchemistCarpetOrientation
} from "./tivara_alchemist_anims";

const CARPET_DEPTH_OFFSET = -0.01;
const CARPET_Y_OFFSET = 20;

/**
 * Renders and syncs the animated isometric waving carpet beneath a TivaraAlchemist sprite.
 * Purely visual: never modifies simulation coordinates or gameplay state.
 * TODO(#951) Replace AI-generated placeholder isometric flying carpet sprites.
 */
export class AlchemistCarpetVisual {
  private readonly scene?: Phaser.Scene;
  private carpetSprite?: Phaser.GameObjects.Sprite;
  private directionSubscription?: Subscription;
  private currentDirection: IsoDirection = "south";
  private destroyed = false;

  constructor(private readonly alchemist: Phaser.GameObjects.Sprite) {
    this.scene = alchemist.scene;
    onObjectReady(alchemist, this.init, this);
    alchemist.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    alchemist.once(HealthComponent.KilledEvent, this.destroy, this);
  }

  private init(): void {
    if (this.destroyed || !this.alchemist.scene || !this.alchemist.active) return;

    const scene = this.alchemist.scene;
    const carpet = scene.add.sprite(
      this.alchemist.x,
      this.alchemist.y + CARPET_Y_OFFSET,
      ALCHEMIST_CARPET_TEXTURE_KEY,
      ALCHEMIST_CARPET_DEFAULT_FRAME
    );
    carpet.setOrigin(this.alchemist.originX, this.alchemist.originY);
    markGameObjectAmbientResponsive(carpet);
    getSceneService(scene, SceneLightingService)?.registerDynamicGameObject(carpet);
    this.carpetSprite = carpet;

    const translateComponent = getActorComponent(this.alchemist, ActorTranslateComponent);
    if (translateComponent) {
      this.directionSubscription = translateComponent.onDirectionChanged.subscribe((direction) => {
        this.applyDirection(direction);
      });
    }

    this.applyDirection(this.currentDirection);
    this.syncTransform();
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncTransform, this);
  }

  applyDirection(direction: IsoDirection): void {
    this.currentDirection = direction;
    if (!this.carpetSprite || this.destroyed) return;
    const { animationKey, flipX } = resolveAlchemistCarpetOrientation(direction);
    this.carpetSprite.setFlipX(flipX);
    if (this.carpetSprite.anims?.currentAnim?.key !== animationKey) {
      if (this.alchemist.scene?.anims?.exists(animationKey)) {
        this.carpetSprite.play(animationKey, true);
      }
    }
  }

  syncTransform(): void {
    if (!this.carpetSprite || this.destroyed) return;
    this.carpetSprite.setPosition(this.alchemist.x, this.alchemist.y + CARPET_Y_OFFSET);
    this.carpetSprite.setDepth(this.alchemist.depth + CARPET_DEPTH_OFFSET);
    this.carpetSprite.setVisible(this.alchemist.visible);
    this.carpetSprite.setAlpha(this.alchemist.alpha);
    this.carpetSprite.setScale(this.alchemist.scaleX, this.alchemist.scaleY);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    (this.alchemist.scene ?? this.scene)?.events?.off(Phaser.Scenes.Events.POST_UPDATE, this.syncTransform, this);
    this.alchemist.off(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    this.alchemist.off(HealthComponent.KilledEvent, this.destroy, this);
    this.directionSubscription?.unsubscribe();
    this.directionSubscription = undefined;
    this.carpetSprite?.destroy();
    this.carpetSprite = undefined;
  }
}
