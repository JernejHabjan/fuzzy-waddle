import { environment } from "@fuzzy-waddle/environments/environment";
import type { Types } from "phaser";
import { baseGameConfig } from "@fuzzy-waddle/platform-game-host/base-game.config";
import MapRiverCrossing from "../scenes/game-maps/MapRiverCrossing";
import PreloadProbableWaffle from "../scenes/preload-scenes/PreloadProbableWaffle";
import { Boot } from "../scenes/preload-scenes/Boot";
import MapEmberEnclave from "../scenes/game-maps/MapEmberEnclave";
import HudProbableWaffle from "../scenes/hud-scenes/HudProbableWaffle";
import GameActionsLayer from "../scenes/hud-scenes/GameActionsLayer";
import EndGameDialog from "../scenes/hud-scenes/EndGameDialog";
import ReconnectRecoveryDialog from "../scenes/hud-scenes/ReconnectRecoveryDialog";
import MapSandbox from "../scenes/game-maps/MapSandbox";
import MapAiOpenEconomy from "../scenes/game-maps/MapAiOpenEconomy";
import MapAiMultiplayer from "../scenes/game-maps/MapAiMultiplayer";
import MapAiBridgeCrossing from "../scenes/game-maps/MapAiBridgeCrossing";
import MapAiFocusedEconomy from "../scenes/game-maps/MapAiFocusedEconomy";

export const probableWaffleGameConfig: Types.Core.GameConfig = {
  ...baseGameConfig,
  // scene: [GrasslandScene, PlaygroundScene],
  scene: [
    Boot,
    PreloadProbableWaffle,
    MapSandbox,
    MapRiverCrossing,
    MapEmberEnclave,
    MapAiOpenEconomy,
    MapAiMultiplayer,
    MapAiBridgeCrossing,
    MapAiFocusedEconomy,
    HudProbableWaffle,
    GameActionsLayer,
    EndGameDialog,
    ReconnectRecoveryDialog
  ],
  physics: {
    default: "arcade",
    arcade: {
      fps: 60,
      debug: !environment.production
    }
  },
  pixelArt: true,
  backgroundColor: "#222",
  plugins: {
    global: [
      // ...(OwnerComponent.useColorReplace
      //   ? [
      //       {
      //         key: Plugins.RexColorReplacePipeline,
      //         plugin: ColorReplacePipelinePlugin,
      //         start: true
      //       }
      //     ]
      //   : [])
    ]
  }
};
