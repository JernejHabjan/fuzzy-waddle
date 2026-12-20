import Phaser from "phaser";
import { getGameObjectCurrentTile, isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { HealthComponent } from "../combat/components/health-component";
import { TileMapTintComponent } from "./tile-map-tint.component";

jest.mock("../../../data/game-object-helper", () => ({
  getGameObjectCurrentTile: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn()
}));
jest.mock("../../../data/actor-component", () => ({}));
jest.mock("../../../library/tile-under-object", () => ({}));
jest.mock("../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../world/services/navigation.service", () => ({ NavigationService: class {} }));
jest.mock("../../../world/tilemap/tilemap.component", () => ({
  TilemapComponent: class {}, MAP_RENDER_DEPTH: { backdrop: -1000, terrain: -999, fog: -998 }
}));
jest.mock("../combat/components/health-component", () => ({ HealthComponent: { KilledEvent: "killed" } }));

const UNTINTED = 0xffffff;
const OLIVAL_TINT = 0x7eb3cb;
const EMBERSTONE_TINT = 0xb5f5fa;

function setupTintMap() {
  const width = 15;
  const height = 15;
  const tiles = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => ({ x, y, tint: UNTINTED }))
  );
  const getTileAt = (x: number, y: number) => tiles[y]?.[x] ?? null;
  const layer = { getTileAt, tilemap: { width, height, tileToWorldXY: () => undefined } };
  const scene = { events: new Phaser.Events.EventEmitter(), children: { getFirst: () => layer } };
  const isTileGridWithoutBlockingObjectsNavigable = ({ x, y }: { x: number; y: number }) => x !== 1 || y !== 0;
  const centers = new Map<Phaser.GameObjects.GameObject, { x: number; y: number }>();
  jest.mocked(getGameObjectCurrentTile).mockImplementation((object) => centers.get(object));
  jest.mocked(getSceneService).mockReturnValue({ isTileGridWithoutBlockingObjectsNavigable });
  jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);

  function addTint(x: number, y: number, tint: number) {
    const actor = Object.assign(new Phaser.Events.EventEmitter(), { scene });
    const gameObject = actor as unknown as Phaser.GameObjects.GameObject;
    centers.set(gameObject, { x, y });
    new TileMapTintComponent(tint, 6).init(gameObject);
    return actor;
  }

  return { addTint, getTileAt };
}

describe("TileMapTintComponent", () => {
  it("uses a six-tile grid radius and clips the tint to real, navigable tiles", () => {
    const { addTint, getTileAt } = setupTintMap();
    addTint(1, 4, OLIVAL_TINT);

    expect(getTileAt(5, 0)?.tint).toBe(OLIVAL_TINT); // Offset (4, -4) is inside the grid radius.
    expect(getTileAt(6, 9)?.tint).toBe(UNTINTED); // Offset (5, 5) is outside the grid radius.
    expect(getTileAt(0, 4)?.tint).toBe(OLIVAL_TINT); // The footprint reaches the map edge.
    expect(getTileAt(1, 0)?.tint).toBe(UNTINTED); // An in-range tile excluded by navigation.
  });

  it("restores a surviving tint after removing an overlapping building at the map edge", () => {
    const { addTint, getTileAt } = setupTintMap();
    const olival = addTint(0, 4, OLIVAL_TINT);
    const emberstone = addTint(0, 7, EMBERSTONE_TINT);
    expect(getTileAt(0, 6)?.tint).toBe(EMBERSTONE_TINT);

    emberstone.emit(HealthComponent.KilledEvent);
    expect(getTileAt(0, 6)?.tint).toBe(OLIVAL_TINT);
    expect(getTileAt(0, 13)?.tint).toBe(UNTINTED);

    olival.emit(Phaser.GameObjects.Events.DESTROY);
    expect(getTileAt(0, 6)?.tint).toBe(UNTINTED);
  });
});
