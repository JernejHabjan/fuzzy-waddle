import { WaterNavigationHelper } from "../water-navigation.helper";
import { NavigationPathfinderDouble } from "./navigation-pathfinder-double";

jest.mock("easystarjs", () => ({
  js: jest.requireActual<typeof import("./navigation-pathfinder-double")>("./navigation-pathfinder-double")
    .NavigationPathfinderDouble
}));

beforeEach(() => {
  NavigationPathfinderDouble.instances = [];
  jest.spyOn(performance, "now").mockReturnValue(0);
});

afterEach(() => jest.restoreAllMocks());

it("keeps a water route intact when an overlay and movement share the same path cache", async () => {
  const paths = new WaterNavigationHelper();
  const engine = NavigationPathfinderDouble.instances[0];
  if (!engine) throw new Error("navigation_test_engine_missing");
  const start = { x: 1, y: 1 };
  const end = { x: 3, y: 1 };
  const route = [start, { x: 2, y: 1 }, end];

  const overlayPath = paths.findPath(start, end);
  engine.finish(0, route);
  const movementPath = await paths.findPath(start, end);
  movementPath?.shift();
  const movementTile = movementPath?.[0];
  if (!movementTile) throw new Error("navigation_test_tile_missing");
  movementTile.x = 10;

  expect(await overlayPath).toEqual([start, { x: 2, y: 1 }, end]);
  expect(await paths.findPath(start, end)).toEqual([start, { x: 2, y: 1 }, end]);
  route.shift();
  expect(await paths.findPath(start, end)).toEqual([start, { x: 2, y: 1 }, end]);
  expect(engine.findPath).toHaveBeenCalledTimes(1);
});
