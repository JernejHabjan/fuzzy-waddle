/** Pixel rectangle describing a sprite frame inside an atlas or spritesheet image. */
export interface AtlasFrameRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Resolved image and source rectangle ready to draw onto a 2D canvas. */
export interface AtlasSpriteDrawInfo {
  image: HTMLImageElement;
  frame: AtlasFrameRect;
}

/**
 * Loads TexturePacker multi-atlases and tile spritesheets for Angular UI views without initializing Phaser.
 */
export interface AtlasServiceInterface {
  atlasImage: HTMLImageElement;

  getSpriteFrame(name: string): Promise<AtlasFrameRect | null>;

  /** Resolves a frame and backing texture image from any registered Probable Waffle atlas or spritesheet key. */
  getAtlasSprite(atlasKey: string, frameName: string): Promise<AtlasSpriteDrawInfo | null>;
}
