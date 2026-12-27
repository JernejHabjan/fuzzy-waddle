import Phaser from "phaser";
import { ActorDepthOverlay, isManagedDepthOverlay } from "../actor-depth-overlay";
import { DepthHelper } from "../depth.helper";
import { shouldCastSceneShadow } from "../lighting/lighting-game-object-meta";
import { WALL_FRONT_OVERLAY_DEPTH_OFFSET, WALL_PREFAB_DEFINITIONS } from "../../../prefabs/buildings/tivara/wall/Wall";
import { WOODEN_WALL_FRONT_OVERLAY_DEPTH_OFFSET } from "../../../prefabs/buildings/shared/wooden-wall/WoodenWall";
import { WOODEN_WALL_PREFAB_DEFINITIONS } from "../../../prefabs/buildings/shared/wooden-wall/wooden-wall-prefab-definitions";
import { WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET } from "../../../prefabs/buildings/shared/wooden-tower/WoodenTower";
import { TALL_WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET } from "../../../prefabs/buildings/shared/tall-wooden-tower/TallWoodenTower";
import { WATCH_TOWER_FRONT_OVERLAY_DEPTH_OFFSET } from "../../../prefabs/buildings/tivara/wall/WatchTower";
import { TALL_STONE_TOWER_FRONT_OVERLAY_DEPTH_OFFSET } from "../../../prefabs/buildings/tivara/tall-stone-tower/TallStoneTower";
import {
  BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS,
  BRIDGE_STONE_FRONT_OVERLAY_DEPTH_OFFSET,
  BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS,
  BRIDGE_STONE_SLICE_COUNT,
  BRIDGE_STONE_SLICE_TILE_OFFSETS_V
} from "../../../prefabs/outside/architecture/river/BridgeStone";

function createFakeImage(x: number, y: number, texture: string, frame: string) {
  const data = new Map<string, unknown>();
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
    setDataEnabled: jest.fn(function (this: any) {
      return this;
    }),
    setData: jest.fn(function (this: any, key: string, value: unknown) {
      data.set(key, value);
      return this;
    }),
    getData: jest.fn((key: string) => data.get(key)),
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
    expect(shouldCastSceneShadow(sprite)).toBe(false);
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

  it("defines frontTexture for every wooden wall variant with bottomLeft or bottomRight palisades", () => {
    for (const def of Object.values(WOODEN_WALL_PREFAB_DEFINITIONS)) {
      const hasFrontMerlon = def.extendedCorners.includes("bottomLeft") || def.extendedCorners.includes("bottomRight");
      expect(Boolean(def.frontTexture)).toBe(hasFrontMerlon);
    }
    expect(WOODEN_WALL_FRONT_OVERLAY_DEPTH_OFFSET).toBe(WALL_FRONT_OVERLAY_DEPTH_OFFSET);
  });

  it("orders wooden tower, watchtower, and stone bridge front overlays relative to units", () => {
    const setUnitDepth = (y: number, z: number) => {
      const unit = {
        x: 0,
        y,
        z,
        depth: 0,
        hasTransformComponent: true,
        getData: () => undefined,
        setDepth(d: number) {
          this.depth = d;
        }
      };
      DepthHelper.setActorDepth(unit as unknown as Phaser.GameObjects.GameObject);
      return unit.depth;
    };

    // WoodenTower (2x2 navigable tiles, navigableHeight=104): southernmost tile is towerY + 32, adjacent south tower starts at towerY + 48
    const woodenTowerY = 500;
    const woodenTowerOverlayDepth = woodenTowerY + WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET;
    expect(setUnitDepth(woodenTowerY + 32, 104)).toBeLessThan(woodenTowerOverlayDepth);
    expect(woodenTowerOverlayDepth).toBeLessThan(setUnitDepth(woodenTowerY + 48, 104));

    // WatchTower (3x3, navigableHeight=156): southernmost tile is towerY + 32, adjacent south tower starts at towerY + 48
    const watchTowerY = 600;
    const watchTowerOverlayDepth = watchTowerY + WATCH_TOWER_FRONT_OVERLAY_DEPTH_OFFSET;
    expect(setUnitDepth(watchTowerY + 32, 156)).toBeLessThan(watchTowerOverlayDepth);
    expect(watchTowerOverlayDepth).toBeLessThan(setUnitDepth(watchTowerY + 48, 156));

    // TallWoodenTower (2x2, navigableHeight=196): southernmost tile is towerY + 32, adjacent south tower starts at towerY + 48
    const tallWoodenTowerY = 650;
    const tallWoodenTowerOverlayDepth = tallWoodenTowerY + TALL_WOODEN_TOWER_FRONT_OVERLAY_DEPTH_OFFSET;
    expect(setUnitDepth(tallWoodenTowerY + 32, 196)).toBeLessThan(tallWoodenTowerOverlayDepth);
    expect(tallWoodenTowerOverlayDepth).toBeLessThan(setUnitDepth(tallWoodenTowerY + 48, 196));

    // TallStoneTower (2x2, navigableHeight=220): southernmost tile is towerY + 32, adjacent south tower starts at towerY + 48
    const tallStoneTowerY = 700;
    const tallStoneTowerOverlayDepth = tallStoneTowerY + TALL_STONE_TOWER_FRONT_OVERLAY_DEPTH_OFFSET;
    expect(setUnitDepth(tallStoneTowerY + 32, 220)).toBeLessThan(tallStoneTowerOverlayDepth);
    expect(tallStoneTowerOverlayDepth).toBeLessThan(setUnitDepth(tallStoneTowerY + 48, 220));

    // BridgeStone (z=0): walkable bottom-left ramp reaches bridgeY + 75, south exit clears parapet past bridgeY + 84
    const bridgeY = 864;
    const bridgeOverlayDepth = bridgeY + BRIDGE_STONE_FRONT_OVERLAY_DEPTH_OFFSET;
    expect(setUnitDepth(bridgeY + 75, 0)).toBeLessThan(bridgeOverlayDepth);
    expect(bridgeOverlayDepth).toBeLessThan(setUnitDepth(bridgeY + 84, 0));

    // Per-tile BridgeStone slices: for every walkable tile j in [-2..+2], base < walkable < front < south shore
    expect(BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS).toHaveLength(BRIDGE_STONE_SLICE_COUNT);
    expect(BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS).toHaveLength(BRIDGE_STONE_SLICE_COUNT);
    for (let s = 1; s <= 5; s++) {
      const j = BRIDGE_STONE_SLICE_TILE_OFFSETS_V[s]!;
      const walkableY = bridgeY + j * 16 + 8;
      const northShoreY = walkableY - 16;
      const southShoreY = walkableY + 16;
      const baseDepth = bridgeY + BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS[s]!;
      const frontDepth = bridgeY + BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS[s]!;
      expect(northShoreY).toBeLessThan(baseDepth);
      expect(baseDepth).toBeLessThan(walkableY);
      expect(walkableY).toBeLessThan(frontDepth);
      expect(frontDepth).toBeLessThan(southShoreY);
    }
  });
});
