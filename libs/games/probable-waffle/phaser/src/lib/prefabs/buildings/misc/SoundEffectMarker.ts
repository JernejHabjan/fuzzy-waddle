import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { isGameObjectActiveInActiveScene, onSceneInitialized } from "../../../data/game-object-helper";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { AudioService } from "../../../world/services/audio.service";
import {
  EnvironmentSfxBirdsSounds,
  EnvironmentSfxLavaSounds,
  EnvironmentSfxSeagullsSounds,
  EnvironmentSfxWaterSounds
} from "../../../sfx/environment-sfx";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";
/* END-USER-IMPORTS */

export default class SoundEffectMarker extends Phaser.GameObjects.Ellipse {
  constructor(scene: Phaser.Scene, x?: number, y?: number, width?: number, height?: number) {
    super(scene, x ?? 64, y ?? 32, width ?? 128, height ?? 64);

    this.isStroked = true;

    /* START-USER-CTR-CODE */
    onSceneInitialized(scene, this.sceneInit, this);
    this.setVisible(false);
    this.removeFromUpdateList();
    this.removeFromDisplayList();
    /* END-USER-CTR-CODE */
  }

  public sfxType: "birds" | "seagulls" | "water_flowing" | "lava" = "birds";

  /* START-USER-CODE */
  private audioService?: AudioService;
  private retryTimer?: Phaser.Time.TimerEvent;

  private sceneInit(): void {
    this.audioService = getSceneService(this.scene, AudioService);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.retryTimer?.remove(false);
      this.retryTimer = undefined;
    });

    // 3 to 5 seconds
    const delay = Phaser.Math.Between(3, 5) * 1000;
    // Intentional wall-clock timer: ambient environment SFX scheduling is non-authoritative.
    this.retryTimer = this.scene.time.delayedCall(delay, () => {
      this.retryTimer = undefined;
      this.playSound();
    });
  }

  private getSoundDefinitions(): SoundDefinition[] | null {
    switch (this.sfxType) {
      case "seagulls":
        return EnvironmentSfxSeagullsSounds;
      case "water_flowing":
        return EnvironmentSfxWaterSounds;
      case "birds":
        return EnvironmentSfxBirdsSounds;
      case "lava":
        return EnvironmentSfxLavaSounds;
      default:
        return null;
    }
  }

  private playSound(): void {
    if (!this.audioService) return;
    if (!isGameObjectActiveInActiveScene(this)) return;
    const soundDefinitions = this.getSoundDefinitions();
    if (!soundDefinitions) return;
    // we can use random here as it's just ambient variation
    const soundDefinition = soundDefinitions[Math.floor(Math.random() * soundDefinitions.length)]!;
    const sound = this.audioService.playSpatialAudioSprite(this, soundDefinition.key, soundDefinition.spriteName, undefined, {
      onComplete: () => {
        this.playSound();
      }
    });
    if (!sound && this.scene?.time) {
      // Retry later when the marker is culled off-screen or audio is still locked.
      this.retryTimer = this.scene.time.delayedCall(1500, () => {
        this.retryTimer = undefined;
        this.playSound();
      });
    }
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
