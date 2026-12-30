import { inject, Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { type AtlasFrameRect, type AtlasServiceInterface, type AtlasSpriteDrawInfo } from "./atlas.service.interface";

interface TexturePackerFrame {
  filename: string;
  frame: AtlasFrameRect;
}

interface TexturePackerTexture {
  image: string;
  frames: TexturePackerFrame[];
}

interface TexturePackerAtlasData {
  textures: TexturePackerTexture[];
}

interface MultiAtlasSourceConfig {
  kind: "multiatlas";
  jsonUrl: string;
  imageBasePath: string;
}

interface SpriteSheetSourceConfig {
  kind: "spritesheet";
  imageUrl: string;
  frameWidth: number;
  frameHeight: number;
}

type AtlasSourceConfig = MultiAtlasSourceConfig | SpriteSheetSourceConfig;

interface LoadedMultiAtlas {
  kind: "multiatlas";
  data: TexturePackerAtlasData;
  imageBasePath: string;
  images: Map<string, Promise<HTMLImageElement | null>>;
}

interface LoadedSpriteSheet {
  kind: "spritesheet";
  image: HTMLImageElement | null;
  frameWidth: number;
  frameHeight: number;
}

type LoadedAtlasEntry = LoadedMultiAtlas | LoadedSpriteSheet;

const ATLAS_BASE_URL = "/assets/probable-waffle/atlas";

/** Known multi-atlases and tile sheets used by Probable Waffle actor and research definitions. */
const ATLAS_SOURCE_REGISTRY: Record<string, AtlasSourceConfig> = {
  gui: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/gui.json`, imageBasePath: ATLAS_BASE_URL },
  factions: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/factions.json`, imageBasePath: ATLAS_BASE_URL },
  units: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/units.json`, imageBasePath: ATLAS_BASE_URL },
  crops: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/crops.json`, imageBasePath: ATLAS_BASE_URL },
  animals: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/animals.json`, imageBasePath: ATLAS_BASE_URL },
  outside: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/outside.json`, imageBasePath: ATLAS_BASE_URL },
  environment_1: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/environment.json`, imageBasePath: ATLAS_BASE_URL },
  animals_2: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/animals_2.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_flower_monster: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/mobs_flower_monster.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  mobs_golems: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_golems.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_orcs_2: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_orcs_2.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_plants: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_plants.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_sand_work: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/mobs_sand_work.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  mobs_snow_wendigo: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/mobs_snow_wendigo.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  mobs_vampires: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_vampires.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_wendigo: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_wendigo.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_banshee: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_banshee.json`, imageBasePath: ATLAS_BASE_URL },
  mobs_medusa: { kind: "multiatlas", jsonUrl: `${ATLAS_BASE_URL}/mobs_medusa.json`, imageBasePath: ATLAS_BASE_URL },
  siege_weapons_catapult: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/siege_weapons_catapult.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  siege_weapons_heavy_catapult: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/siege_weapons_heavy_catapult.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  siege_weapons_ballista: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/siege_weapons_ballista.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  siege_weapons_cannon: {
    kind: "multiatlas",
    jsonUrl: `${ATLAS_BASE_URL}/siege_weapons_cannon.json`,
    imageBasePath: ATLAS_BASE_URL
  },
  alchemist: {
    kind: "multiatlas",
    jsonUrl: "/assets/probable-waffle/spritesheets/characters/tivara/alchemist/alchemist.json",
    imageBasePath: "/assets/probable-waffle/spritesheets/characters/tivara/alchemist"
  },
  tiles_1: {
    kind: "spritesheet",
    imageUrl: "/assets/probable-waffle/tilesets/tiles.png",
    frameWidth: 64,
    frameHeight: 32
  }
};

/**
 * Caches TexturePacker multi-atlas manifests, texture sheets, and tile sheets for Angular UI components.
 * Preserves legacy `gui` atlas fields for achievement sprites while exposing key-based lookup via {@link getAtlasSprite}.
 */
@Injectable({
  providedIn: "root"
})
export class AtlasService implements AtlasServiceInterface {
  atlasData: TexturePackerAtlasData | undefined;
  atlasImage = new Image();

  atlasLoaded = false;
  private loadingPromise: Promise<void> | null = null;
  private readonly loadedAtlases = new Map<string, Promise<LoadedAtlasEntry | null>>();

  private readonly http = inject(HttpClient);

  private loadAtlas(): Promise<void> {
    if (this.atlasLoaded) {
      return Promise.resolve();
    }

    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = firstValueFrom(this.http.get<TexturePackerAtlasData>(`${ATLAS_BASE_URL}/gui.json`))
      .then((data) => {
        this.atlasData = data;
        this.atlasImage.src = `${ATLAS_BASE_URL}/gui.png`;

        return new Promise<void>((resolve) => {
          this.atlasImage.onload = () => {
            this.atlasLoaded = true;
            resolve();
          };
          this.atlasImage.onerror = () => {
            resolve();
          };
        });
      })
      .catch(() => {
        this.loadingPromise = null;
      });

    return this.loadingPromise;
  }

  async getSpriteFrame(name: string): Promise<AtlasFrameRect | null> {
    if (!this.atlasLoaded) {
      await this.loadAtlas();
    }

    if (!this.atlasData) return null;

    for (const texture of this.atlasData.textures) {
      const frame = texture.frames.find((f) => f.filename === name);
      if (frame) {
        return frame.frame;
      }
    }

    return null;
  }

  /**
   * Resolves both the texture sheet image and frame bounds for an arbitrary Probable Waffle atlas key.
   * Returns `null` cleanly when the atlas key or frame name does not exist or fails to load.
   */
  async getAtlasSprite(atlasKey: string, frameName: string): Promise<AtlasSpriteDrawInfo | null> {
    if (!atlasKey || !frameName) {
      return null;
    }

    if (atlasKey === "gui" && this.atlasLoaded && this.atlasData) {
      const legacyFrame = await this.getSpriteFrame(frameName);
      return legacyFrame ? { image: this.atlasImage, frame: legacyFrame } : null;
    }

    const entry = await this.loadAtlasEntry(atlasKey);
    if (!entry) {
      return null;
    }

    if (entry.kind === "spritesheet") {
      return this.resolveSpriteSheetFrame(entry, frameName);
    }

    return this.resolveMultiAtlasFrame(entry, frameName);
  }

  /** Loads and memoizes an atlas manifest or spritesheet image once per atlas key. */
  private loadAtlasEntry(atlasKey: string): Promise<LoadedAtlasEntry | null> {
    const existing = this.loadedAtlases.get(atlasKey);
    if (existing) {
      return existing;
    }

    const config = ATLAS_SOURCE_REGISTRY[atlasKey];
    if (!config) {
      return Promise.resolve(null);
    }

    const loadTask: Promise<LoadedAtlasEntry | null> =
      config.kind === "spritesheet"
        ? this.loadImage(config.imageUrl).then((image) => ({
            kind: "spritesheet" as const,
            image,
            frameWidth: config.frameWidth,
            frameHeight: config.frameHeight
          }))
        : firstValueFrom(this.http.get<TexturePackerAtlasData>(config.jsonUrl))
            .then((data) => ({
              kind: "multiatlas" as const,
              data,
              imageBasePath: config.imageBasePath,
              images: new Map<string, Promise<HTMLImageElement | null>>()
            }))
            .catch(() => null);

    this.loadedAtlases.set(atlasKey, loadTask);
    return loadTask;
  }

  /** Finds a matching frame across all textures of a multi-atlas and loads its backing PNG sheet on demand. */
  private async resolveMultiAtlasFrame(
    entry: LoadedMultiAtlas,
    frameName: string
  ): Promise<AtlasSpriteDrawInfo | null> {
    for (const texture of entry.data.textures ?? []) {
      const matched = texture.frames.find((candidate) => candidate.filename === frameName);
      if (matched) {
        const image = await this.getMultiAtlasImage(entry, texture.image);
        return image ? { image, frame: matched.frame } : null;
      }
    }

    return null;
  }

  /** Computes tile grid coordinates for numeric frame indices in a uniform spritesheet. */
  private resolveSpriteSheetFrame(entry: LoadedSpriteSheet, frameName: string): AtlasSpriteDrawInfo | null {
    const image = entry.image;
    const trimmedFrameName = frameName.trim();
    if (!/^\d+$/.test(trimmedFrameName)) {
      return null;
    }

    const frameIndex = Number.parseInt(trimmedFrameName, 10);
    if (!image || !Number.isFinite(frameIndex) || frameIndex < 0) {
      return null;
    }

    const naturalWidth = image.naturalWidth || image.width;
    const naturalHeight = image.naturalHeight || image.height;
    const columns = Math.floor(naturalWidth / entry.frameWidth);
    if (columns <= 0) {
      return null;
    }

    const col = frameIndex % columns;
    const row = Math.floor(frameIndex / columns);
    const y = row * entry.frameHeight;
    if (naturalHeight > 0 && y + entry.frameHeight > naturalHeight) {
      return null;
    }

    return {
      image,
      frame: {
        x: col * entry.frameWidth,
        y,
        w: entry.frameWidth,
        h: entry.frameHeight
      }
    };
  }

  /** Loads and caches a single PNG sheet referenced by a multi-atlas texture entry. */
  private getMultiAtlasImage(entry: LoadedMultiAtlas, textureImage: string): Promise<HTMLImageElement | null> {
    const existing = entry.images.get(textureImage);
    if (existing) {
      return existing;
    }

    const imageTask = this.loadImage(`${entry.imageBasePath}/${textureImage}`);
    entry.images.set(textureImage, imageTask);
    return imageTask;
  }

  /** Resolves an HTMLImageElement once decoded, or `null` if the asset cannot be loaded. */
  private loadImage(url: string): Promise<HTMLImageElement | null> {
    return new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });
  }
}
