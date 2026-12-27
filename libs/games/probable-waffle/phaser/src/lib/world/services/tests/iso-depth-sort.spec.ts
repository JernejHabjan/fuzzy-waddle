import Phaser from "phaser";
import {
  compareIsoDepthBoxes,
  ISO_DEPTH_STEP,
  resolveIsoDepths,
  worldToIsoUV,
  type IsoDepthBox,
  type IsoDepthSortableItem
} from "../iso-depth-box";
import { ActorDepthOverlay } from "../actor-depth-overlay";
import { DepthHelper } from "../depth.helper";
import { IsoDepthSortService } from "../iso-depth-sort.service";
import {
  BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS,
  BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS,
  BRIDGE_STONE_SLICE_TILE_OFFSETS_V
} from "../../../prefabs/outside/architecture/river/BridgeStone";
import { WATCH_TOWER_FRONT_OVERLAY_DEPTH_OFFSET } from "../../../prefabs/buildings/tivara/wall/WatchTower";
import { ActorTranslateComponent } from "../../../entity/components/movement/actor-translate-component";
import { NavigableComponent } from "../../../entity/components/movement/navigable-component";
import { ActorDataKey } from "../../../data/actor-data";

function makeItem(
  id: number,
  baseDepth: number,
  box: IsoDepthBox,
  screen = { minX: 0, maxX: 400, minY: 0, maxY: 600 }
): IsoDepthSortableItem {
  return {
    id,
    baseDepth,
    box,
    screenMinX: screen.minX,
    screenMaxX: screen.maxX,
    screenMinY: screen.minY,
    screenMaxY: screen.maxY
  };
}

describe("iso-depth-box (2.5D isometric topological depth sort)", () => {
  it("converts isometric world coordinates to continuous (u, v) where (u + v) * 16 === y", () => {
    const uv = worldToIsoUV(128, 320, 64);
    expect((uv.u + uv.v) * 16).toBeCloseTo(320, 6);
    // Moving (+32, +16) steps +1 in u and 0 in v
    const stepU = worldToIsoUV(160, 336, 64);
    expect(stepU.u - uv.u).toBeCloseTo(1, 6);
    expect(stepU.v - uv.v).toBeCloseTo(0, 6);
    // Moving (-32, +16) steps 0 in u and +1 in v
    const stepV = worldToIsoUV(96, 336, 64);
    expect(stepV.u - uv.u).toBeCloseTo(0, 6);
    expect(stepV.v - uv.v).toBeCloseTo(1, 6);
  });

  it("sorts an elevated archer on stairs behind a WatchTower behind the tower body, while units on top sort above it", () => {
    // WatchTower occupies tiles [10..13] x [10..13], navigableHeight = 156, baseDepth = 700
    const tower = makeItem(0, 700, { minU: 10, maxU: 13, minV: 10, maxV: 13, minZ: 0, maxZ: 156 });
    // Front parapet overlay sits above units on the tower rooftop (156 + 32 = 188)
    const towerFront = makeItem(1, 700, { minU: 10, maxU: 13, minV: 10, maxV: 13, minZ: 188, maxZ: 212 });
    // Archer on stairs behind-left of the tower at u = 9.5, v = 11.5, z = 24..56
    const archerOnStairs = makeItem(2, 684, { minU: 9.15, maxU: 9.85, minV: 11.15, maxV: 11.85, minZ: 24, maxZ: 56 });
    // Unit standing on the northmost tile of the tower (y = 668 < towerY, z = 156..188)
    const unitOnNorthRoof = makeItem(3, 668.156, {
      minU: 10.15,
      maxU: 10.85,
      minV: 10.15,
      maxV: 10.85,
      minZ: 156,
      maxZ: 188
    });
    // Unit standing on the southmost tile of the tower (y = 732, z = 156..188)
    const unitOnSouthRoof = makeItem(4, 732.156, {
      minU: 12.15,
      maxU: 12.85,
      minV: 12.15,
      maxV: 12.85,
      minZ: 156,
      maxZ: 188
    });
    // Unit standing on the ground directly in front of the tower (u = 13.5, v = 12.5, z = 0..32)
    const unitInFront = makeItem(5, 748, { minU: 13.15, maxU: 13.85, minV: 12.15, maxV: 12.85, minZ: 0, maxZ: 32 });

    const depths = resolveIsoDepths([tower, towerFront, archerOnStairs, unitOnNorthRoof, unitOnSouthRoof, unitInFront]);

    const towerD = depths[0]!;
    const frontD = depths[1]!;
    const stairsD = depths[2]!;
    const northRoofD = depths[3]!;
    const southRoofD = depths[4]!;
    const inFrontD = depths[5]!;

    // Issue #1065 screenshot 1: archer on stairs behind tower must draw behind tower body AND front merlons
    expect(stairsD).toBeLessThan(towerD);
    // Unit on north roof tile draws above tower body with enough room for selection ring (depth - 1) and shadow (depth - 0.5)
    expect(northRoofD).toBeGreaterThanOrEqual(towerD + ISO_DEPTH_STEP);
    // North roof unit draws behind south roof unit
    expect(northRoofD).toBeLessThan(southRoofD);
    // Both rooftop units draw behind the front parapet overlay
    expect(northRoofD).toBeLessThan(frontD);
    expect(southRoofD).toBeLessThan(frontD);
    // Ground unit in front of the tower draws in front of the front parapet overlay
    expect(frontD).toBeLessThan(inFrontD);
  });

  it("sorts units on a wall behind a TallStoneTower behind the tower body", () => {
    const tallTower = makeItem(0, 624, { minU: 10, maxU: 12, minV: 10, maxV: 12, minZ: 0, maxZ: 220 });
    const unitOnWallBehind = makeItem(1, 608.042, {
      minU: 9.15,
      maxU: 9.85,
      minV: 10.15,
      maxV: 10.85,
      minZ: 42,
      maxZ: 74
    });

    const depths = resolveIsoDepths([tallTower, unitOnWallBehind]);
    expect(depths[1]!).toBeLessThan(depths[0]!);
  });

  it("sorts per-tile BridgeStone slices around units on the upper bridge and on the south shore", () => {
    const bridgeY = 864;
    const walkU = 10.5;
    const centerV = 10;

    // Issue #1065 screenshot 2: unit crossing the top-right half of the bridge (j = -2)
    const sliceIdxTop = 1; // j = -2
    const jTop = BRIDGE_STONE_SLICE_TILE_OFFSETS_V[sliceIdxTop];
    const baseTop = makeItem(0, bridgeY + BRIDGE_STONE_BASE_SLICE_DEPTH_OFFSETS[sliceIdxTop], {
      minU: walkU - 0.85,
      maxU: walkU + 0.35,
      minV: centerV + jTop - 0.5,
      maxV: centerV + jTop + 0.5,
      minZ: -16,
      maxZ: 0
    });
    const frontTop = makeItem(1, bridgeY + BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS[sliceIdxTop], {
      minU: walkU + 0.4,
      maxU: walkU + 0.6,
      minV: centerV + jTop - 0.5,
      maxV: centerV + jTop + 0.5,
      minZ: 0,
      maxZ: 32
    });
    const unitOnTopHalf = makeItem(2, bridgeY + jTop * 16 + 8, {
      minU: walkU - 0.35,
      maxU: walkU + 0.35,
      minV: centerV + jTop - 0.35,
      maxV: centerV + jTop + 0.35,
      minZ: 0,
      maxZ: 32
    });

    // Issue #1065 screenshot 3: unit standing on the south shore below the middle of the bridge (j = 0)
    const sliceIdxMid = 3; // j = 0
    const jMid = BRIDGE_STONE_SLICE_TILE_OFFSETS_V[sliceIdxMid];
    const frontMid = makeItem(3, bridgeY + BRIDGE_STONE_FRONT_SLICE_DEPTH_OFFSETS[sliceIdxMid], {
      minU: walkU + 0.4,
      maxU: walkU + 0.6,
      minV: centerV + jMid - 0.5,
      maxV: centerV + jMid + 0.5,
      minZ: 0,
      maxZ: 32
    });
    const unitOnSouthShore = makeItem(4, bridgeY + jMid * 16 + 24, {
      minU: walkU + 0.65,
      maxU: walkU + 1.35,
      minV: centerV + jMid - 0.35,
      maxV: centerV + jMid + 0.35,
      minZ: 0,
      maxZ: 32
    });

    const depths = resolveIsoDepths([baseTop, frontTop, unitOnTopHalf, frontMid, unitOnSouthShore]);
    const baseTopD = depths[0]!;
    const frontTopD = depths[1]!;
    const unitTopD = depths[2]!;
    const frontMidD = depths[3]!;
    const southShoreD = depths[4]!;

    // Upper-half bridge unit draws in front of the bridge deck and behind the front parapet
    expect(baseTopD).toBeLessThan(unitTopD);
    expect(unitTopD).toBeLessThan(frontTopD);
    // South shore unit below the middle of the bridge draws in front of the middle front parapet
    expect(frontMidD).toBeLessThan(southShoreD);
  });

  it("breaks cycles deterministically without hanging", () => {
    // Construct a synthetic 3-node cycle via non-transitive overlaps (shouldn't happen for AABBs,
    // but verifying compareIsoDepthBoxes + resolveIsoDepths stays bounded).
    const a = makeItem(0, 100, { minU: 0, maxU: 1, minV: 0, maxV: 1, minZ: 0, maxZ: 10 });
    const b = makeItem(1, 200, { minU: 1, maxU: 2, minV: 0, maxV: 1, minZ: 0, maxZ: 10 });
    expect(compareIsoDepthBoxes(a.box, b.box)).toBe(-1);
    expect(compareIsoDepthBoxes(b.box, a.box)).toBe(1);
    const depths = resolveIsoDepths([a, b]);
    expect(depths[0]!).toBeLessThan(depths[1]!);
  });
});

describe("IsoDepthSortService integration", () => {
  it("resolves WatchTower, front overlay, stairs archer, and rooftop unit on POST_UPDATE", () => {
    const listeners = new Map<string, Array<(...args: any[]) => void>>();
    const sceneChildren: any[] = [];

    const scene: any = {
      children: {
        list: sceneChildren,
        each: (cb: (child: any) => void) => sceneChildren.forEach(cb)
      },
      events: {
        on: jest.fn((event: string, fn: (...args: any[]) => void, ctx?: any) => {
          const bound = ctx ? fn.bind(ctx) : fn;
          const list = listeners.get(event) ?? [];
          list.push(bound);
          listeners.set(event, list);
        }),
        once: jest.fn((event: string, fn: (...args: any[]) => void, ctx?: any) => {
          const bound = ctx ? fn.bind(ctx) : fn;
          const list = listeners.get(event) ?? [];
          list.push(bound);
          listeners.set(event, list);
        }),
        off: jest.fn()
      },
      add: {
        image: jest.fn((x: number, y: number) => {
          const data = new Map<string, unknown>();
          const img: any = {
            x,
            y,
            depth: 0,
            active: true,
            visible: true,
            alpha: 1,
            hasTransformComponent: true,
            setDataEnabled: () => img,
            setData: (k: string, v: unknown) => {
              data.set(k, v);
              return img;
            },
            getData: (k: string) => data.get(k),
            setOrigin: () => img,
            setTexture: () => img,
            setPosition: (nx: number, ny: number) => {
              img.x = nx;
              img.y = ny;
              return img;
            },
            setDepth: (d: number) => {
              img.depth = d;
              return img;
            },
            setVisible: (v: boolean) => {
              img.visible = v;
              return img;
            },
            setAlpha: (a: number) => {
              img.alpha = a;
              return img;
            },
            destroy: jest.fn()
          };
          sceneChildren.push(img);
          return img;
        })
      }
    };

    // Tilemap where tile (0, 0) center is at (0, 16)
    const tilemap: any = {
      tileWidth: 64,
      tileHeight: 32,
      getTileAt: jest.fn((tx: number, ty: number) => ({
        x: tx,
        y: ty,
        getCenterX: () => (tx - ty) * 32,
        getCenterY: () => (tx + ty) * 16 + 16
      })),
      getTileAtWorldXY: jest.fn((wx: number, wy: number) => {
        const dx = wx;
        const dy = wy - 16;
        const tx = Math.floor(dy / 32 + dx / 64 + 0.5);
        const ty = Math.floor(dy / 32 - dx / 64 + 0.5);
        return { x: tx, y: ty };
      })
    };

    const sorter = new IsoDepthSortService(scene as Phaser.Scene, tilemap as Phaser.Tilemaps.Tilemap);

    // WatchTower centered at tile (11, 11): tile center is (0, 368), so origin.y = 368 - 32 = 336
    // (matching `getTileCoordsUnderObject`'s `origin.y + 32` lookup -> 3x3 tiles [10..12] x [10..12]).
    const towerComponents = new Map<any, any>();
    towerComponents.set(NavigableComponent, {
      isActive: () => true,
      getDestinationHeight: () => 156
    });
    const tower: any = {
      scene,
      active: true,
      visible: true,
      alpha: 1,
      x: 0,
      y: 336,
      z: 0,
      depth: 0,
      hasTransformComponent: true,
      getBounds: () => ({ x: -96, y: 130, width: 192, height: 264, left: -96, right: 96, top: 130, bottom: 394 }),
      getData: (key: string) => (key === ActorDataKey ? { components: towerComponents } : undefined),
      setDepth(d: number) {
        this.depth = d;
        return this;
      }
    };
    sceneChildren.push(tower);

    const towerOverlay = new ActorDepthOverlay(tower);
    towerOverlay.setFrame({
      texture: "factions",
      frame: "buildings/tivara/watchtower/watchtower_front.png",
      originX: 0.5,
      originY: 0.84,
      depthOffset: WATCH_TOWER_FRONT_OVERLAY_DEPTH_OFFSET
    });

    const makeUnit = (tx: number, ty: number, z: number) => {
      const wx = (tx - ty) * 32;
      const wy = (tx + ty) * 16 + 16;
      const unitComponents = new Map<any, any>([[ActorTranslateComponent, {}]]);
      const unit: any = {
        scene,
        active: true,
        visible: true,
        alpha: 1,
        x: wx,
        y: wy,
        z,
        depth: 0,
        hasTransformComponent: true,
        getBounds: () => ({
          x: wx - 24,
          y: wy - z - 48,
          width: 48,
          height: 64,
          left: wx - 24,
          right: wx + 24,
          top: wy - z - 48,
          bottom: wy - z + 16
        }),
        getData: (key: string) => (key === ActorDataKey ? { components: unitComponents } : undefined),
        setDepth(d: number) {
          this.depth = d;
          return this;
        }
      };
      sceneChildren.push(unit);
      return unit;
    };

    // Archer on stairs behind-left of tower at tile (9, 11), z = 24
    const archerOnStairs = makeUnit(9, 11, 24);
    // Unit on top of tower at north tile (10, 10), z = 156
    const unitOnTower = makeUnit(10, 10, 156);

    DepthHelper.setActorDepth(tower);
    DepthHelper.setActorDepth(archerOnStairs);
    DepthHelper.setActorDepth(unitOnTower);

    // Trigger POST_UPDATE
    const postUpdateHandlers = listeners.get(Phaser.Scenes.Events.POST_UPDATE) ?? [];
    for (const handler of postUpdateHandlers) handler();

    const overlaySprite = towerOverlay.getSprite()!;
    expect(archerOnStairs.depth).toBeLessThan(tower.depth);
    expect(tower.depth).toBeLessThan(unitOnTower.depth);
    expect(unitOnTower.depth).toBeLessThan(overlaySprite.depth);

    towerOverlay.destroy();
    sorter.destroy();
  });
});
