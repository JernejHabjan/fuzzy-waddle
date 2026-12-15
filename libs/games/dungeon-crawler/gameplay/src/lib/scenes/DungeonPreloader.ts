import { Scene } from "phaser";
import { type CreateSceneFromObjectConfig } from "@fuzzy-waddle/platform-game-host/phaser/scene/scene-config.interface";
import { DungeonCrawlerScenes } from "../dungeonCrawlerScenes";
import { preloadMarketArt } from "../market/market-art";

export default class DungeonPreloader extends Scene implements CreateSceneFromObjectConfig {
  constructor() {
    super({ key: DungeonCrawlerScenes.PreloadSceneDungeon });
  }

  preload() {
    preloadMarketArt(this);
  }

  create() {
    this.scene.start("market");
  }
}
