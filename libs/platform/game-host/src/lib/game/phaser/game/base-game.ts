import Phaser from "phaser";
import { Game } from "phaser";
import { ReadableTextScenePlugin } from "./readable-text-scene-plugin";
import type { BaseGameData } from "./base-game-data";

export class BaseGame<TGameData extends BaseGameData = BaseGameData> extends Game {
  constructor(gameConfig?: Phaser.Types.Core.GameConfig, data?: TGameData) {
    super({
      ...gameConfig,
      callbacks: {
        ...gameConfig?.callbacks,
        preBoot: (game) => {
          game.registry.set("data", data);
          if (game.config.pixelArt) {
            game.plugins.installScenePlugin("fuzzyWaddleReadableText", ReadableTextScenePlugin);
          }
        }
      }
    });
  }

  get data(): TGameData {
    return this.registry.get("data");
  }
}
