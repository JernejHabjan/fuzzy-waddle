import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getGameObjectCurrentTile, isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { MovementFormation } from "../movement-formation";
import { FlyingComponent } from "../../components/movement/flying-component";
import type { AttackRangeCheck } from "../../components/combat/attack-range";
import { getActorComponent } from "../../../data/actor-component";
import { movementTestFixture } from "../movement-test-fixture";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { MovementOccupancyService } from "../../../world/services/movement-occupancy.service";
import { getTileCoordsUnderObject } from "../../../library/tile-under-object";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));
jest.mock("../../../data/game-object-helper", () => ({
  getGameObjectCurrentTile: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  isSceneActive: jest.fn()
}));
jest.mock("../../../library/tile-under-object", () => ({ getTileCoordsUnderObject: jest.fn() }));

describe("native formation selection", () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.restoreAllMocks());

  function flyingGroup(size: number, current: Vector2Simple) {
    const fixtures = Array.from({ length: size }, () => movementTestFixture());
    const ids = fixtures.map((_, index) => `flyer:${index}`);
    const actors = new Map(ids.map((id, index) => [id, fixtures[index]!.actor]));
    const occupancy = new MovementOccupancyService(fixtures[0]!.scene);
    jest.mocked(getActorComponent).mockImplementation((actor, component) => {
      const index = fixtures.findIndex((fixture) => fixture.actor === actor);
      if (index < 0) return undefined;
      if (component === IdComponent) return { id: ids[index] } as never;
      return component === FlyingComponent ? ({} as never) : undefined;
    });
    const index = {
      getActorById: (id: string) => actors.get(id),
      getAllIdActors: () => [...actors.values()]
    };
    jest.mocked(getTileCoordsUnderObject).mockReturnValue([current]);
    jest
      .mocked(getSceneService)
      .mockImplementation((_scene, service) =>
        service === ActorIndexSystem
          ? (index as never)
          : service === MovementOccupancyService
            ? (occupancy as never)
            : undefined
      );
    jest.mocked(getGameObjectCurrentTile).mockReturnValue(current);
    const formations = fixtures.map(({ runtime }) => {
      Object.assign(runtime.tileMapComponent!.tilemap, { width: 15, height: 15 });
      return new MovementFormation(runtime);
    });
    return { formations, ids, occupancy };
  }

  it("gives five flyers different nearby tiles and leaves the friendly target's tile clear", () => {
    const { formations, ids } = flyingGroup(5, { x: 1, y: 1 });
    const target = { x: 7, y: 7 };
    const destinations = formations.map((formation) => formation.getAirMoveDestination(target, ids));

    expect(new Set(destinations.map((destination) => JSON.stringify(destination))).size).toBe(5);
    expect(destinations).toEqual(
      expect.arrayContaining([
        { x: 7, y: 6, z: 0 },
        { x: 8, y: 7, z: 0 },
        { x: 7, y: 8, z: 0 },
        { x: 6, y: 7, z: 0 }
      ])
    );
    for (const tile of destinations) {
      expect(tile).toBeDefined();
      expect(Math.max(Math.abs(tile!.x - target.x), Math.abs(tile!.y - target.y))).toBe(1);
    }
  });

  it("assigns autonomous flyers different firing tiles outside the entire building footprint", () => {
    const { formations } = flyingGroup(5, { x: 1, y: 7 });
    const targetTile = { x: 7, y: 7 };
    const coversTargetTile = (tile: Vector2Simple) =>
      Math.abs(tile.x - targetTile.x) <= 1 && Math.abs(tile.y - targetTile.y) <= 1;
    const destinations = formations.map((formation, index) => {
      const canAttackFrom = (tile: Vector2Simple) => {
        const distance = Math.hypot(tile.x - targetTile.x, tile.y - targetTile.y);
        return index === 0 ? distance <= 2 : distance <= 3;
      };
      const tile = formation.getAirAttackDestination({ targetTile, coversTargetTile, canAttackFrom });
      expect(tile && !coversTargetTile(tile) && canAttackFrom(tile)).toBe(true);
      return tile;
    });
    expect(new Set(destinations.map((destination) => JSON.stringify(destination))).size).toBe(5);
  });

  it("checks the nearest free tiles first when the preferred friendly slot is reserved", () => {
    const { formations, ids, occupancy } = flyingGroup(2, { x: 1, y: 1 });
    occupancy.reserveAirDestination("other-flyer", { x: 8, y: 7 }, 0);

    expect(formations[1]!.getAirMoveDestination({ x: 7, y: 7 }, ids)).toEqual({ x: 7, y: 6, z: 0 });
  });

  it("checks for room to spread without reserving and allows an overlap when there is only one firing tile", () => {
    const current = { x: 3, y: 2 };
    const { formations, ids, occupancy } = flyingGroup(2, current);
    const targetTile = { x: 4, y: 2 };
    const onlyOtherTile = (tile: Vector2Simple) => tile.x === 4 && tile.y === 3;
    const range = {
      targetTile,
      coversTargetTile: (tile) => tile.x === targetTile.x && tile.y === targetTile.y,
      canAttackFrom: onlyOtherTile
    } satisfies AttackRangeCheck;
    const alreadyInRange = {
      ...range,
      canAttackFrom: (tile: Vector2Simple) => onlyOtherTile(tile) || (tile.x === current.x && tile.y === current.y)
    };

    expect(formations[0]!.shouldSpreadForAirAttack(alreadyInRange, ids)).toBe(false);
    expect(formations[1]!.shouldSpreadForAirAttack(alreadyInRange, ids)).toBe(true);
    expect(occupancy.getAirDestination(ids[1]!)).toBeNull();
    expect(formations[0]!.getAirAttackDestination(range)).toEqual({ x: 4, y: 3, z: 0 });
    expect(formations[1]!.shouldSpreadForAirAttack(alreadyInRange, ids)).toBe(false);
    expect(formations[1]!.getAirAttackDestination(range)).toEqual({ x: 4, y: 3, z: 0 });
    expect(occupancy.getAirDestination(ids[1]!)).toBeNull();
    expect(formations[1]!.getAirAttackDestination({ ...range, canAttackFrom: () => false })).toBeUndefined();
  });

  it("moves an autonomous flyer off a building edge even if the only outside firing tile is reserved", () => {
    const current = { x: 3, y: 2 };
    const { formations, occupancy } = flyingGroup(1, current);
    const targetTile = { x: 4, y: 2 };
    const outside = { x: 2, y: 2 };
    const coversTargetTile = (tile: Vector2Simple) => tile.y === targetTile.y && tile.x >= 3 && tile.x <= 5;
    const range = {
      targetTile,
      coversTargetTile,
      canAttackFrom: (tile) => coversTargetTile(tile) || (tile.x === outside.x && tile.y === outside.y)
    } satisfies AttackRangeCheck;
    const formation = formations[0]!;
    occupancy.reserveAirDestination("other", outside, 0);

    expect(formation.shouldSpreadForAirAttack(range, [])).toBe(true);
    expect(formation.getAirAttackDestination(range)).toEqual({ ...outside, z: 0 });
    expect(formation.getAirAttackDestination({ ...range, canAttackFrom: coversTargetTile })).toBeUndefined();
  });

  it("allocates flying slots without probing ground navigation", async () => {
    const f = movementTestFixture(),
      formation = new MovementFormation(f.runtime),
      tile = { x: 0, y: 0, z: 0 };
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:1"])).toBe(tile);
    const lookup = jest.mocked(getActorComponent).getMockImplementation();
    jest
      .mocked(getActorComponent)
      .mockImplementation((actor, component) =>
        component === FlyingComponent ? ({} as never) : lookup?.(actor, component)
      );
    Object.assign(f.runtime.tileMapComponent!.tilemap, { width: 5, height: 5 });
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:1", "actor:2"])).toEqual(tile);
    expect(f.occupancy.reserveAirDestination).toHaveBeenCalledWith("actor:1", { x: 0, y: 0 }, 0);
    expect(f.navigation.getConnectedNavigableTiles).not.toHaveBeenCalled();
    expect(f.occupancy.reserveDestination).not.toHaveBeenCalled();
  });

  it("prefers same-height slots, ignores destination blockers and tries another slot after a reservation conflict", async () => {
    const f = movementTestFixture(),
      formation = new MovementFormation(f.runtime),
      tile = { x: 0, y: 0, z: 0 };
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue([{ x: 0, y: 0 }]);
    f.occupancy.reserveDestination.mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:2", "actor:1"])).toEqual({ x: 1, y: 0, z: 0 });
    expect(f.navigation.getConnectedNavigableTiles).toHaveBeenCalledWith(
      { x: 0, y: 0 },
      { sameHeightOnly: true, maxTiles: 96 }
    );
    expect(f.navigation.getConnectedNavigableTiles).toHaveBeenCalledTimes(1);
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mock.calls.map((call) => call[1])).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    ]);
    expect(f.occupancy.getDynamicBlockersForActor).toHaveBeenCalledWith("actor:1", {
      includeDestinationReservations: false
    });
    expect(f.occupancy.reserveDestination).toHaveBeenCalledTimes(2);
  });

  it("retains an already occupied formation slot when the pathfinder returns an empty arrival path", async () => {
    const f = movementTestFixture();
    const formation = new MovementFormation(f.runtime);
    const tile = { x: 0, y: 0, z: 0 };
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValueOnce([]).mockResolvedValue([
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    ]);
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:1", "actor:2"])).toEqual(tile);
    expect(f.occupancy.reserveDestination).toHaveBeenCalledWith("actor:1", [{ x: 0, y: 0 }], 0);
    expect(f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers).toHaveBeenCalledTimes(1);
  });

  it("rejects an empty path if the actor moved away while the query was pending", async () => {
    const f = movementTestFixture();
    const formation = new MovementFormation(f.runtime);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(async () => {
      jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 3, y: 3 });
      return [];
    });
    const tile = { x: 0, y: 0, z: 0 };
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:1", "actor:2"])).toBe(tile);
    expect(f.occupancy.reserveDestination).not.toHaveBeenCalled();
  });

  it("does not read live tiles or reserve a slot after disposal during a path query", async () => {
    const f = movementTestFixture();
    const formation = new MovementFormation(f.runtime);
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(async () => {
      jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(false);
      return [];
    });
    const tile = { x: 0, y: 0, z: 0 };
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:1", "actor:2"])).toBe(tile);
    expect(getGameObjectCurrentTile).not.toHaveBeenCalled();
    expect(f.occupancy.reserveDestination).not.toHaveBeenCalled();
  });

  it("drops the formation reservation if a newer standing order takes authority during the lookup", async () => {
    const f = movementTestFixture();
    const formation = new MovementFormation(f.runtime);
    const tile = { x: 0, y: 0, z: 0 };
    let mayReserve = true;
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockImplementation(async () => {
      mayReserve = false;
      return [{ x: 0, y: 0 }];
    });

    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:1", "actor:2"], () => mayReserve)).toBe(tile);
    expect(f.occupancy.reserveDestination).not.toHaveBeenCalled();
  });

  it("preserves the lexicographic ID slot assignment and no-path fallback", async () => {
    const f = movementTestFixture(),
      formation = new MovementFormation(f.runtime),
      tile = { x: 0, y: 0, z: 0 };
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue([{ x: 0, y: 0 }]);
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:0", "actor:1"])).toEqual({ x: 1, y: 0, z: 0 });
    f.navigation.findPathFromGameObjectToTileAvoidingDynamicBlockers.mockResolvedValue(null);
    expect(await formation.getTileVec3ByDynamicFlocking(tile, ["actor:0", "actor:1"])).toBe(tile);
    expect(f.occupancy.reserveDestination).toHaveBeenCalledTimes(1);
  });
});
