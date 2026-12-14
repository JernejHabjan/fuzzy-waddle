import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { buildLoadingScreenModel } from "./loading-screen-model";

export class Boot extends ProbableWaffleScene {
  constructor() {
    super("Boot");
  }

  override preload(): void {
    this.load.pack("pack", "assets/probable-waffle/asset-packers/preload-asset-pack.json");
    this.preloadLoadingScreenAssets();
  }

  override create(): void {
    this.scene.start("PreloadProbableWaffle");
  }

  private preloadLoadingScreenAssets(): void {
    const gameInstance = this.baseGameData?.gameInstance;
    const mapInfo = this.tryGetMapInfo();
    if (!gameInstance || !mapInfo) {
      return;
    }

    const model = buildLoadingScreenModel(gameInstance, mapInfo);
    if (model.mapThumbnailPath && !this.textures.exists(model.mapThumbnailTextureKey)) {
      this.load.image(model.mapThumbnailTextureKey, model.mapThumbnailPath);
    }

    const avatarProvider = this.baseGameData.avatarProvider;
    if (!avatarProvider) {
      return;
    }

    for (const player of model.players) {
      if (this.textures.exists(player.avatarTextureKey)) {
        continue;
      }
      const dataUri = avatarProvider.getAvatar(player.avatarSeed);
      if (!dataUri) {
        continue;
      }
      if (dataUri.startsWith("data:image/svg+xml")) {
        this.load.svg(player.avatarTextureKey, dataUri, { width: 64, height: 64 });
      } else {
        this.load.image(player.avatarTextureKey, dataUri);
      }
    }
  }

  private tryGetMapInfo() {
    try {
      return this.mapInfo;
    } catch {
      return undefined;
    }
  }
}
