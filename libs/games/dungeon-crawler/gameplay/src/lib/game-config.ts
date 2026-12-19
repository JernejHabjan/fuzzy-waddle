import DungeonPreloader from "./scenes/DungeonPreloader";
import MarketScene from "./market/market-scene";
import { baseGameConfig } from "@fuzzy-waddle/platform-game-host/base-game.config";
import type Phaser from "phaser";

export const dungeonCrawlerGameConfig: Phaser.Types.Core.GameConfig = {
  ...baseGameConfig,
  pixelArt: true,
  backgroundColor: "#201d28",
  scene: [DungeonPreloader, MarketScene]
};
