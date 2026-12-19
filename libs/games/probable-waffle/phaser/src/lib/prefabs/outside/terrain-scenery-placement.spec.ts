import { EventEmitter } from "node:events";
import Phaser from "phaser";
import { BehaviorSubject, filter, take } from "rxjs";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { onSceneInitialized } from "../../data/game-object-helper";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { TERRAIN_TILES_CHANGED_EVENT } from "../../world/services/territory/territory-events";
import RockPiles1 from "./nature/rock_piles/RockPiles1";
import RockPiles2 from "./nature/rock_piles/RockPiles2";
import RockPiles3 from "./nature/rock_piles/RockPiles3";
import RockPiles5 from "./nature/rock_piles/RockPiles5";
import RockPiles6 from "./nature/rock_piles/RockPiles6";
import { applyTerrainSceneryOnPlacement } from "./terrain-scenery-placement";

jest.mock("../../core/probable-waffle.scene", () => ({ ProbableWaffleScene: class {} }));
jest.mock("../../data/game-object-helper", () => ({ onSceneInitialized: jest.fn() }));
jest.mock("phaser", () => {
  const { EventEmitter } = jest.requireActual<typeof import("node:events")>("node:events");
  return {
    GameObjects: {
      Events: { ADDED_TO_SCENE: "addedtoscene", DESTROY: "destroy" },
      Image: class extends EventEmitter {
        displayList = {};
        frame: { name: string };
        texture = { has: () => true };

        constructor(
          public scene: Phaser.Scene,
          public x: number,
          public y: number,
          _texture: string,
          frame: string
        ) {
          super();
          this.frame = { name: frame };
        }

        setOrigin() {}

        setFrame(name: string) {
          this.frame.name = name;
        }
      }
    }
  };
});

const rock = "nature/rock_piles/1.png";
const snowRock = "nature/rock_piles/1_snow.png";

function setupPlacement(
  options: {
    terrain?: string;
    frame?: string;
    snowFrame?: string;
    hasVariant?: boolean;
    creating?: boolean;
  } = {}
) {
  const getTileAtWorldXY = jest.fn(() => (options.terrain ? { properties: { terrainType: options.terrain } } : null));
  const tilemap = { layers: [], getTileAtWorldXY };
  const component = new TilemapComponent(tilemap as unknown as Phaser.Tilemaps.Tilemap);
  const components = options.creating ? [] : [component];
  const events = new EventEmitter();
  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events,
    getSceneGameData: () => ({ components })
  });
  const initialized = new BehaviorSubject(!options.creating);
  jest
    .mocked(onSceneInitialized)
    .mockImplementation((_scene, callback) => initialized.pipe(filter(Boolean), take(1)).subscribe(callback));
  const image = Object.assign(new EventEmitter(), {
    scene,
    displayList: null as object | null,
    x: -64,
    y: 112,
    frame: { name: options.frame ?? rock },
    texture: { key: "outside", has: jest.fn(() => options.hasVariant ?? true) },
    setFrame: jest.fn((name: string) => {
      image.frame.name = name;
    })
  });
  applyTerrainSceneryOnPlacement(image as unknown as Phaser.GameObjects.Image, rock, options.snowFrame ?? snowRock);
  const add = () => {
    image.displayList = {};
    image.emit("addedtoscene");
  };
  const initialize = () => {
    components.push(component);
    initialized.next(true);
  };
  add();
  return { scene, events, image, getTileAtWorldXY, add, initialize };
}

describe("terrain scenery placement", () => {
  it.each([
    [1, RockPiles1],
    [2, RockPiles2],
    [3, RockPiles3],
    [5, RockPiles5],
    [6, RockPiles6]
  ] as const)("uses the snow-covered artwork for RockPiles%i on snow", (number, Prefab) => {
    const { scene, initialize } = setupPlacement({ terrain: "snow", creating: true });
    const prefab = new Prefab(scene, 1088, 1040);

    initialize();

    expect(prefab.frame.name).toBe(`nature/rock_piles/${number}_snow_covered.png`);
  });

  it("reads terrain from the tilemap component once the scene is initialized", () => {
    const { image, initialize, getTileAtWorldXY } = setupPlacement({ terrain: "snow", creating: true });
    expect(getTileAtWorldXY).not.toHaveBeenCalled();

    image.y = 128;
    initialize();

    expect(getTileAtWorldXY).toHaveBeenCalledWith(-64, 128, false, undefined, 0);
    expect(image.setFrame).toHaveBeenCalledWith(snowRock, false, false);
  });

  it("applies the snowy frame upon placement in a running scene", () => {
    const { image } = setupPlacement({ terrain: "snow" });
    expect(image.setFrame).toHaveBeenCalledWith(snowRock, false, false);
  });

  it("uses the prefab's snow frame and returns to its regular frame on grassy re-placement", () => {
    const covered = "nature/rock_piles/1_snow_covered.png";
    const { image, getTileAtWorldXY, add } = setupPlacement({ terrain: "snow", snowFrame: covered });
    expect(image.frame.name).toBe(covered);

    image.displayList = null;
    getTileAtWorldXY.mockReturnValue({ properties: { terrainType: "grass" } });
    add();

    expect(image.frame.name).toBe(rock);
  });

  it.each([
    ["grass", { terrain: "grass" }],
    ["unmapped ground", {}],
    ["a missing atlas frame", { terrain: "snow", hasVariant: false }],
    ["an unpaired frame", { terrain: "snow", frame: "nature/rocks/1.png" }]
  ])("preserves the authored frame for %s", (_condition, options) => {
    const { image } = setupPlacement(options);
    expect(image.setFrame).not.toHaveBeenCalled();
  });

  it("cancels pending initialization if the image is destroyed", () => {
    const { image, initialize, getTileAtWorldXY } = setupPlacement({ terrain: "snow", creating: true });
    image.emit("destroy");
    initialize();

    expect(getTileAtWorldXY).not.toHaveBeenCalled();
  });

  it("waits for a detached image to be placed after initialization", () => {
    const { image, initialize, getTileAtWorldXY, add } = setupPlacement({ terrain: "snow", creating: true });
    image.displayList = null;
    initialize();
    expect(getTileAtWorldXY).not.toHaveBeenCalled();

    add();
    expect(image.frame.name).toBe(snowRock);
  });

  it("reacts live when terrain tiles change to snow and back to grass after placement", () => {
    const { events, image, getTileAtWorldXY } = setupPlacement({ terrain: "grass" });
    expect(image.frame.name).toBe(rock);

    getTileAtWorldXY.mockReturnValue({ properties: { terrainType: "snow" } });
    events.emit(TERRAIN_TILES_CHANGED_EVENT, { tiles: [{ x: 0, y: 0, biome: "snow" }] });
    expect(image.frame.name).toBe(snowRock);

    getTileAtWorldXY.mockReturnValue({ properties: { terrainType: "grass" } });
    events.emit(TERRAIN_TILES_CHANGED_EVENT, { tiles: [{ x: 0, y: 0, biome: null }] });
    expect(image.frame.name).toBe(rock);
  });
});
