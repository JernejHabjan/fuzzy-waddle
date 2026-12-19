import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { BOT_AVATAR_TEXTURE_KEY, buildLoadingScreenModel } from "./loading-screen-model";

export class Boot extends ProbableWaffleScene {
  constructor() {
    super("Boot");
  }

  override preload(): void {
    this.load.pack("pack", "assets/probable-waffle/asset-packers/preload-asset-pack.json");
    if (!this.textures.exists("gui")) {
      this.load.pack("asset-pack-gui", "assets/probable-waffle/asset-packers/asset-pack-probable-waffle-gui.json");
    }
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
    if (model.backgroundImagePath && !this.textures.exists(model.backgroundTextureKey)) {
      this.load.image(model.backgroundTextureKey, model.backgroundImagePath);
    }
    if (model.mapThumbnailPath && !this.textures.exists(model.mapThumbnailTextureKey)) {
      this.load.image(model.mapThumbnailTextureKey, model.mapThumbnailPath);
    }

    if (model.players.some((player) => player.isAi) && !this.textures.exists(BOT_AVATAR_TEXTURE_KEY)) {
      this.load.svg(BOT_AVATAR_TEXTURE_KEY, "assets/probable-waffle/loading/bot-avatar.svg", { width: 64, height: 64 });
    }

    const avatarProvider = this.baseGameData.avatarProvider;
    if (!avatarProvider) {
      return;
    }

    for (const player of model.players) {
      if (player.isAi || this.textures.exists(player.avatarTextureKey)) {
        continue;
      }
      const dataUri = avatarProvider.getAvatar(player.avatarSeed);
      if (!dataUri) {
        continue;
      }
      if (dataUri.toLowerCase().startsWith("data:image/svg+xml")) {
        const svgDataUri = toPhaserSvgDataUri(dataUri);
        if (svgDataUri) {
          this.load.svg(player.avatarTextureKey, svgDataUri, { width: 64, height: 64 });
        }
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

export function toPhaserSvgDataUri(dataUri: string): string | undefined {
  const commaIndex = dataUri.indexOf(",");
  if (commaIndex === -1) {
    return undefined;
  }

  const header = dataUri.slice(0, commaIndex).toLowerCase();
  if (!header.startsWith("data:image/svg+xml")) {
    return undefined;
  }

  const payload = dataUri.slice(commaIndex + 1);
  if (header.includes(";base64")) {
    const trimmed = payload.trim();
    if (!trimmed) {
      return undefined;
    }
    try {
      atob(trimmed);
      return `data:image/svg+xml;base64,${trimmed}`;
    } catch {
      return undefined;
    }
  }

  try {
    const decodedSvg = decodeURIComponent(payload);
    if (!decodedSvg) {
      return undefined;
    }
    const bytes = new TextEncoder().encode(decodedSvg);
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return `data:image/svg+xml;base64,${btoa(binary)}`;
  } catch {
    return undefined;
  }
}
