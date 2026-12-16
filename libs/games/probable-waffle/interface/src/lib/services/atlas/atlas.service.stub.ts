import { type AtlasFrameRect, type AtlasServiceInterface, type AtlasSpriteDrawInfo } from "./atlas.service.interface";

const defaultFrame: AtlasFrameRect = { x: 0, y: 0, w: 32, h: 32 };
const defaultImage = new Image();

export const atlasServiceStub = {
  atlasImage: defaultImage,
  getSpriteFrame(): Promise<AtlasFrameRect | null> {
    return Promise.resolve(defaultFrame);
  },
  getAtlasSprite(): Promise<AtlasSpriteDrawInfo | null> {
    return Promise.resolve({ image: defaultImage, frame: defaultFrame });
  }
} satisfies AtlasServiceInterface;
