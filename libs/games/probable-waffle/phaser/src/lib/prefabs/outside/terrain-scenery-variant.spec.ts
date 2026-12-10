import { EventEmitter } from "node:events";
import Phaser from "phaser";
import { applyTerrainSceneryOnPlacement } from "./terrain-scenery-variant";

jest.mock("phaser", () => ({
  GameObjects: { Events: { ADDED_TO_SCENE: "addedtoscene", DESTROY: "destroy" } },
  Scenes: { CREATING: 4, RUNNING: 5, Events: { CREATE: "create" } },
  Tilemaps: { Tilemap: class {} }
}));

const rock = "nature/rock_piles/1.png";
const snowRock = "nature/rock_piles/1_snow.png";

function setupPlacement(options: { terrain?: string; frame?: string; hasVariant?: boolean; creating?: boolean } = {}) {
  const getTileAtWorldXY = jest.fn(() => (options.terrain ? { properties: { terrainType: options.terrain } } : null));
  const tilemap = Object.assign(Object.create(Phaser.Tilemaps.Tilemap.prototype), {
    layers: [{ tilemapLayer: { getTileAtWorldXY } }]
  });
  const scene = {
    tilemap,
    sys: { settings: { status: options.creating ? Phaser.Scenes.CREATING : Phaser.Scenes.RUNNING } },
    events: new EventEmitter()
  };
  const image = Object.assign(new EventEmitter(), {
    scene,
    x: -64,
    y: 112,
    frame: { name: options.frame ?? rock },
    texture: { key: "outside", has: jest.fn(() => options.hasVariant ?? true) },
    setFrame: jest.fn()
  });
  applyTerrainSceneryOnPlacement(image as unknown as Phaser.GameObjects.Image);
  image.emit("addedtoscene");
  return { image, scene, getTileAtWorldXY };
}

describe("terrain scenery placement", () => {
  it("uses the current ground tile after the editor finishes creating the scene", () => {
    const { image, scene, getTileAtWorldXY } = setupPlacement({ terrain: "snow", creating: true });
    expect(getTileAtWorldXY).not.toHaveBeenCalled();

    image.y = 128;
    scene.events.emit("create");

    expect(getTileAtWorldXY).toHaveBeenCalledWith(-64, 128);
    expect(image.setFrame).toHaveBeenCalledWith(snowRock, false, false);
    expect(image.listenerCount("destroy")).toBe(0);
  });

  it("applies the snowy frame upon placement in a running scene", () => {
    const { image } = setupPlacement({ terrain: "snow" });
    expect(image.setFrame).toHaveBeenCalledWith(snowRock, false, false);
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

  it("cancels the startup lookup if the image is destroyed during scene creation", () => {
    const { image, scene, getTileAtWorldXY } = setupPlacement({ terrain: "snow", creating: true });
    image.emit("destroy");
    scene.events.emit("create");

    expect(getTileAtWorldXY).not.toHaveBeenCalled();
    expect(scene.events.listenerCount("create")).toBe(0);
  });
});
