import Phaser from "phaser";
import { ActorDepthOverlay, isManagedDepthOverlay } from "../actor-depth-overlay";
import { DepthHelper } from "../depth.helper";
import { WALL_FRONT_OVERLAY_DEPTH_OFFSET, WALL_PREFAB_DEFINITIONS } from "../../../prefabs/buildings/tivara/wall/Wall";

function createFakeImage(x: number, y: number, texture: string, frame: string) {
  const image = {
    x,
    y,
    texture,
    frame,
    originX: 0.5,
    originY: 0.5,
    depth: 0,
    visible: true,
    alpha: 1,
    destroyed: false,
    hasTransformComponent: true,
    setTexture: jest.fn(function (this: any, nextTexture: string, nextFrame: string) {
      this.texture = nextTexture;
      this.frame = nextFrame;
      return this;
    }),
    setOrigin: jest.fn(function (this: any, ox: number, oy: number) {
      this.originX = ox;
      this.originY = oy;
      return this;
    }),
    setPosition: jest.fn(function (this: any, nx: number, ny: number) {
      this.x = nx;
      this.y = ny;
      return this;
    }),
    setDepth: jest.fn(function (this: any, d: number) {
      this.depth = d;
      return this;
    }),
    setVisible: jest.fn(function (this: any, v: boolean) {
      this.visible = v;
      return this;
    }),
    setAlpha: jest.fn(function (this: any, a: number) {
      this.alpha = a;
      return this;
    }),
    destroy: jest.fn(function (this: any) {
      this.destroyed = true;
    })
  };
  return image;
}

function createFakeOwner(x: number, y: number) {
  const createdImages: ReturnType<typeof createFakeImage>[] = [];
  const scene = {
    add: {
      image: jest.fn((ix: number, iy: number, texture: string, frame: string) => {
        const img = createFakeImage(ix, iy, texture, frame);
        createdImages.push(img);
        return img;
      })
    }
  };
  const owner = {
    scene,
    x,
    y,
    z: 0,
    depth: 0,
    visible: true,
    alpha: 1,
    hasTransformComponent: true,
    getData: () => undefined,
    setDepth: jest.fn(function (this: any, d: number) {
      this.depth = d;
      return this;
    })
  };
  return { owner: owner as unknown as Phaser.GameObjects.GameObject, ownerRaw: owner, createdImages };
}

describe("ActorDepthOverlay & DepthHelper integration", () => {
  it("sorts wall front overlay above a unit standing on the wall and below a unit on the next wall south", () => {
    const { owner, ownerRaw } = createFakeOwner(128, 704);
    const overlay = new ActorDepthOverlay(owner);
    overlay.setFrame({
      texture: "factions",
      frame: "buildings/tivara/wall/wall_full_front.png",
      originX: 0.5,
      originY: 0.8269,
      depthOffset: WALL_FRONT_OVERLAY_DEPTH_OFFSET
    });

    DepthHelper.setActorDepth(owner);

    const sprite = overlay.getSprite() as any;
    expect(sprite).toBeDefined();
    expect(isManagedDepthOverlay(sprite)).toBe(true);
    expect(ownerRaw.depth).toBe(704);

    // Unit on this wall: y = 704, z = 42 -> depth = 704 + 84 = 788
    const unitOnWall = {
      x: 128,
      y: 704,
      z: 42,
      depth: 0,
      hasTransformComponent: true,
      getData: () => undefined,
      setDepth(d: number) {
        this.depth = d;
      }
    };
    DepthHelper.setActorDepth(unitOnWall as unknown as Phaser.GameObjects.GameObject);

    // Unit on next wall south: y = 720, z = 42 -> depth = 720 + 84 = 804
    const unitOnSouthWall = {
      x: 96,
      y: 720,
      z: 42,
      depth: 0,
      hasTransformComponent: true,
      getData: () => undefined,
      setDepth(d: number) {
        this.depth = d;
      }
    };
    DepthHelper.setActorDepth(unitOnSouthWall as unknown as Phaser.GameObjects.GameObject);

    expect(ownerRaw.depth).toBeLessThan(unitOnWall.depth);
    expect(unitOnWall.depth).toBeLessThan(sprite.depth);
    expect(sprite.depth).toBeLessThan(unitOnSouthWall.depth);

    // Whole-scene DepthHelper pass must not overwrite the managed overlay's depth
    DepthHelper.setActorDepth(sprite);
    expect(sprite.depth).toBe(704 + WALL_FRONT_OVERLAY_DEPTH_OFFSET);

    overlay.destroy();
    expect(sprite.destroyed).toBe(true);
  });

  it("syncs visibility, alpha, and frame clearing with the owner", () => {
    const { owner, ownerRaw } = createFakeOwner(64, 300);
    const overlay = new ActorDepthOverlay(owner);
    overlay.setFrame({
      texture: "factions",
      frame: "buildings/tivara/wall/wall_bottom_left_front.png",
      originX: 0.5,
      originY: 0.835,
      depthOffset: WALL_FRONT_OVERLAY_DEPTH_OFFSET
    });

    const sprite = overlay.getSprite() as any;
    expect(sprite.visible).toBe(true);

    overlay.setActive(false);
    expect(sprite.visible).toBe(false);

    overlay.setActive(true);
    expect(sprite.visible).toBe(true);

    ownerRaw.visible = false;
    overlay.syncFromOwner();
    expect(sprite.visible).toBe(false);

    ownerRaw.visible = true;
    ownerRaw.alpha = 0;
    overlay.syncFromOwner();
    expect(sprite.visible).toBe(true);
    expect(sprite.alpha).toBe(0);

    overlay.setFrame(null);
    expect(sprite.visible).toBe(false);

    overlay.destroy();
  });

  it("defines frontTexture for every wall variant with bottomLeft or bottomRight merlons", () => {
    for (const def of Object.values(WALL_PREFAB_DEFINITIONS)) {
      const hasFrontMerlon = def.extendedCorners.includes("bottomLeft") || def.extendedCorners.includes("bottomRight");
      expect(Boolean(def.frontTexture)).toBe(hasFrontMerlon);
    }
  });
});
