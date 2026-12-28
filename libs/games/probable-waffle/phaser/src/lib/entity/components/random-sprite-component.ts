import Phaser from "phaser";
import { onSceneInitialized } from "../../data/game-object-helper";
import { RandomService } from "../../world/services/random.service";
import { getSceneService } from "../../world/services/scene-component-helpers";

/**
 * Picks one frame at random from the provided list and applies it to the parent
 * GameObject once the scene is initialized (or immediately if already initialized).
 *
 * Used for static environment objects that have multiple visual variants
 * (e.g. several gravestone sprites) so the world looks varied without
 * requiring a separate prefab per variant.
 */
export class RandomSpriteComponent {
  private readonly baseTextureKey?: string;

  constructor(gameObject: Phaser.GameObjects.GameObject, frames: string[]) {
    if (!frames.length) return;
    if (gameObject instanceof Phaser.GameObjects.Image || gameObject instanceof Phaser.GameObjects.Sprite) {
      this.baseTextureKey = gameObject.texture?.key;
    }

    const onDestroy = () => {
      subscription.unsubscribe();
    };

    // Map prefabs construct during editorCreate() before GameProbableWaffleScene registers RandomService.
    const subscription = onSceneInitialized(
      gameObject.scene,
      () => {
        gameObject.off(Phaser.GameObjects.Events.DESTROY, onDestroy);
        this.applyRandomFrame(gameObject, frames);
      },
      this
    );

    if (!subscription.closed) {
      gameObject.once(Phaser.GameObjects.Events.DESTROY, onDestroy);
    }
  }

  private applyRandomFrame(gameObject: Phaser.GameObjects.GameObject, frames: string[]): void {
    if (!gameObject.active) return;
    const randomService = getSceneService(gameObject.scene, RandomService);
    if (!randomService) return;
    const frame: string = randomService.pick(frames);
    if (gameObject instanceof Phaser.GameObjects.Image || gameObject instanceof Phaser.GameObjects.Sprite) {
      if (this.baseTextureKey && gameObject.texture?.key !== this.baseTextureKey) {
        gameObject.setTexture(this.baseTextureKey, frame);
      } else {
        gameObject.setFrame(frame);
      }
    }
  }
}
