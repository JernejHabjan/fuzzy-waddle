import Phaser from "phaser";
import { getActorComponent } from "../../../data/actor-component";
import { getBlockingTileCoordsUnderObject, getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import { NavigableComponent } from "../../../entity/components/movement/navigable-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { NavigationObjectGrid } from "../navigation-object-grid";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../library/tile-under-object", () => ({
  getTileCoordsUnderObject: jest.fn(),
  getBlockingTileCoordsUnderObject: jest.fn()
}));

it("can omit transient colliders for persistent route-clearance projections", () => {
  const scene = {} as Phaser.Scene;
  const mobile = { active: true, scene, tile: { x: 0, y: 0 } } as Phaser.GameObjects.GameObject & {
    tile: { x: number; y: number };
  };
  const building = { active: true, scene, tile: { x: 1, y: 0 } } as Phaser.GameObjects.GameObject & {
    tile: { x: number; y: number };
  };
  const actors = [mobile, building];
  Reflect.set(scene, "children", {
    each: (visit: (actor: Phaser.GameObjects.GameObject) => void) => actors.forEach(visit)
  });
  const tilemap = { getTileAt: (x: number, y: number) => ({ x, y }) } as unknown as Phaser.Tilemaps.Tilemap;
  jest
    .mocked(getActorComponent)
    .mockImplementation((actor, component) =>
      component === ColliderComponent ? ({ colliderDefinition: { enabled: true } } as never) : undefined
    );
  jest
    .mocked(getBlockingTileCoordsUnderObject)
    .mockImplementation((_tilemap, actor) => [(actor as typeof mobile).tile]);

  const projection = new NavigationObjectGrid(scene, tilemap, false).build([[0, 0]], (actor) => actor !== mobile);

  expect(projection).toEqual([[undefined, 1]]);
});

it("keeps an open gate doorway clear while its pillars remain blocked", () => {
  const gate = {} as Phaser.GameObjects.GameObject;
  const scene = {
    children: { each: (visit: (actor: Phaser.GameObjects.GameObject) => void) => visit(gate) }
  } as unknown as Phaser.Scene;
  const tilemap = { getTileAt: (x: number, y: number) => ({ x, y }) } as unknown as Phaser.Tilemaps.Tilemap;
  jest
    .mocked(getActorComponent)
    .mockImplementation((_actor, component) =>
      component === ColliderComponent ? ({ colliderDefinition: { enabled: true } } as never) : undefined
    );
  jest.mocked(getBlockingTileCoordsUnderObject).mockReturnValue([
    { x: 0, y: 0 },
    { x: 2, y: 0 }
  ]);

  expect(new NavigationObjectGrid(scene, tilemap, false).build([[0, 0, 0]])).toEqual([[1, undefined, 1]]);
});

it("ignores killed actors and non-actor rubble visuals while their death fadeout is still active", () => {
  const scene = {} as Phaser.Scene;
  const killedBuilding = { active: true, scene, tile: { x: 0, y: 0 } } as Phaser.GameObjects.GameObject & {
    tile: { x: number; y: number };
  };
  const killedBridge = { active: true, scene, tile: { x: 1, y: 0 } } as Phaser.GameObjects.GameObject & {
    tile: { x: number; y: number };
  };
  const rubbleVisual = { active: true, scene, tile: { x: 0, y: 0 } } as Phaser.GameObjects.GameObject & {
    tile: { x: number; y: number };
  };
  const actors = [killedBuilding, killedBridge, rubbleVisual];
  Reflect.set(scene, "children", {
    each: (visit: (actor: Phaser.GameObjects.GameObject) => void) => actors.forEach(visit)
  });
  const tilemap = { getTileAt: (x: number, y: number) => ({ x, y }) } as unknown as Phaser.Tilemaps.Tilemap;
  jest.mocked(getActorComponent).mockImplementation((actor, component) => {
    if (component === HealthComponent && (actor === killedBuilding || actor === killedBridge)) {
      return { killed: true } as never;
    }
    if (component === ColliderComponent && actor === killedBuilding) {
      return { colliderDefinition: { enabled: true } } as never;
    }
    if (component === NavigableComponent && actor === killedBridge) {
      return { navigableDefinition: {} } as never;
    }
    return undefined;
  });
  jest
    .mocked(getBlockingTileCoordsUnderObject)
    .mockImplementation((_tilemap, actor) => [(actor as typeof killedBuilding).tile]);
  jest
    .mocked(getTileCoordsUnderObject)
    .mockImplementation((_tilemap, actor) => [(actor as typeof killedBuilding).tile]);

  const projection = new NavigationObjectGrid(scene, tilemap, false).build([[0, 1]]);

  expect(projection).toEqual([[undefined, undefined]]);
});

it("applies navigable override only when NavigableComponent is active (lowered vs lifted drawbridge)", () => {
  let active = true;
  const drawbridge = { active: true, tile: { x: 1, y: 0 } } as Phaser.GameObjects.GameObject & {
    tile: { x: number; y: number };
  };
  const scene = {
    children: { each: (visit: (actor: Phaser.GameObjects.GameObject) => void) => visit(drawbridge) }
  } as unknown as Phaser.Scene;
  const tilemap = { getTileAt: (x: number, y: number) => ({ x, y }) } as unknown as Phaser.Tilemaps.Tilemap;
  jest.mocked(getActorComponent).mockImplementation((_actor, component) => {
    if (component === ColliderComponent) return { colliderDefinition: { enabled: true } } as never;
    if (component === NavigableComponent) return { navigableDefinition: {}, isActive: () => active } as never;
    return undefined;
  });
  jest
    .mocked(getBlockingTileCoordsUnderObject)
    .mockImplementation(() => (active ? [] : [{ x: 1, y: 0 }]));
  jest.mocked(getTileCoordsUnderObject).mockReturnValue([{ x: 1, y: 0 }]);

  // Lowered drawbridge overrides blocked moat/water tile to passable (0)
  expect(new NavigationObjectGrid(scene, tilemap, false).build([[0, 1]])).toEqual([[undefined, 0]]);

  // Lifted drawbridge leaves tile blocked (1)
  active = false;
  expect(new NavigationObjectGrid(scene, tilemap, false).build([[0, 1]])).toEqual([[undefined, 1]]);
});

