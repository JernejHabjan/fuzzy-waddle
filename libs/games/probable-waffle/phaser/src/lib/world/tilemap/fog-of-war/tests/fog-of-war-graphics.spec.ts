import Phaser from "phaser";
import { FogOfWarGraphics } from "../fog-of-war-graphics";

const original = Object.getOwnPropertyDescriptor(Phaser.GameObjects.Graphics.prototype, "willRender");
const originalSetDepth = Object.getOwnPropertyDescriptor(Phaser.GameObjects.Graphics.prototype, "setDepth");
const base = jest.fn();
const setDepth = jest.fn();
const emptyTilemap = { layers: [] } as unknown as Phaser.Tilemaps.Tilemap;
beforeEach(() => {
  base.mockReset().mockReturnValue(true);
  setDepth.mockReset();
  Object.defineProperty(Phaser.GameObjects.Graphics.prototype, "willRender", { configurable: true, value: base });
  Object.defineProperty(Phaser.GameObjects.Graphics.prototype, "setDepth", { configurable: true, value: setDepth });
});
afterEach(() => {
  if (original) Object.defineProperty(Phaser.GameObjects.Graphics.prototype, "willRender", original);
  else Reflect.deleteProperty(Phaser.GameObjects.Graphics.prototype, "willRender");
  if (originalSetDepth) Object.defineProperty(Phaser.GameObjects.Graphics.prototype, "setDepth", originalSetDepth);
  else Reflect.deleteProperty(Phaser.GameObjects.Graphics.prototype, "setDepth");
});

it("refreshes against the actual rendering camera after its view was resolved, including a second camera", () => {
  const refresh = jest.fn();
  const graphics = new FogOfWarGraphics({} as Phaser.Scene, emptyTilemap, refresh);
  const camera = { worldView: { x: 0 } } as Phaser.Cameras.Scene2D.Camera;
  camera.worldView.x = 3000;
  expect(graphics.willRender(camera)).toBe(true);
  expect(refresh).toHaveBeenLastCalledWith(camera);
  const second = { worldView: { x: -3000 } } as Phaser.Cameras.Scene2D.Camera;
  expect(graphics.willRender(second)).toBe(true);
  expect(refresh).toHaveBeenLastCalledWith(second);
  expect(base.mock.contexts).toEqual([graphics, graphics]);
});

it("preserves engine camera filtering and skips render callbacks after disposal", () => {
  const refresh = jest.fn();
  const graphics = new FogOfWarGraphics({} as Phaser.Scene, emptyTilemap, refresh);
  const camera = {} as Phaser.Cameras.Scene2D.Camera;
  base.mockReturnValue(false);
  expect(graphics.willRender(camera)).toBe(false);
  expect(refresh).not.toHaveBeenCalled();
  Reflect.set(graphics, "scene", undefined);
  base.mockReturnValue(true);
  expect(graphics.willRender(camera)).toBe(false);
  expect(refresh).not.toHaveBeenCalled();
});

it("draws fog above the ground and below isometric actors, including objects north of the map origin", () => {
  const terrain = { setDepth: jest.fn() };
  const tilemap = { layers: [{ tilemapLayer: terrain }, { tilemapLayer: null }] } as unknown as Phaser.Tilemaps.Tilemap;
  new FogOfWarGraphics({} as Phaser.Scene, tilemap, jest.fn());

  const groundDepth = terrain.setDepth.mock.calls[0]![0];
  const fogDepth = setDepth.mock.calls[0]![0];
  expect(groundDepth).toBeGreaterThan(-1000); // River Crossing's backdrop
  expect(fogDepth).toBeGreaterThan(groundDepth);
  expect(fogDepth).toBeLessThan(-16); // North-edge scenery still occludes actors by its normal depth
});
