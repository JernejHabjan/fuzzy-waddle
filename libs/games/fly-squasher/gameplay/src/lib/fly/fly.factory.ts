import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { Fly } from "./fly";
import { FlyHealthComponent } from "./components/fly-health-component";
import { type WorldSpeedState } from "./components/fly-movement-component";
import { FlySquasherAudio } from "../audio";

export class FlyFactory {
  static spawnFly(
    scene: BaseScene,
    worldSpeedState: WorldSpeedState,
    audio: FlySquasherAudio,
    canBeHit?: () => boolean
  ): Fly {
    const fly = new Fly(scene, worldSpeedState, audio, { type: "normal", canBeHit });
    fly.registerGameObject();
    fly.components.findComponent(FlyHealthComponent).setVisibilityUiComponent(false);
    return fly;
  }

  static spawnFlyBoss(
    scene: BaseScene,
    worldSpeedState: WorldSpeedState,
    audio: FlySquasherAudio,
    canBeHit?: () => boolean
  ): Fly {
    const bossFly = new Fly(scene, worldSpeedState, audio, { type: "boss", canBeHit });
    bossFly.registerGameObject();
    return bossFly;
  }

  static spawnFlyLargeBoss(
    scene: BaseScene,
    worldSpeedState: WorldSpeedState,
    audio: FlySquasherAudio,
    canBeHit?: () => boolean
  ): Fly {
    const bossFly = new Fly(scene, worldSpeedState, audio, { type: "large-boss", canBeHit });
    bossFly.registerGameObject();
    return bossFly;
  }
}
