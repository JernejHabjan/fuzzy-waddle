import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { findStaticallyBlockedRouteTile, type MovementRouteNavigation } from "../movement-route-validation";

function navigation(options: { blocked?: string[]; closedEdges?: string[] } = {}): MovementRouteNavigation {
  const blocked = new Set(options.blocked ?? []);
  const closed = new Set(options.closedEdges ?? []);
  return {
    isTileNavigable: (tile) => !blocked.has(`${tile.x},${tile.y}`),
    canTraverseBetweenTiles: (from, to) => !closed.has(`${from.x},${from.y}>${to.x},${to.y}`)
  };
}

const ground = MovementTerrainType.Ground;
const route = [
  { x: 1, y: 0 },
  { x: 2, y: 0 },
  { x: 3, y: 0 }
];

describe("findStaticallyBlockedRouteTile", () => {
  it("accepts a route that is still navigable and connected", () => {
    expect(findStaticallyBlockedRouteTile(navigation(), { x: 0, y: 0 }, route, ground)).toBeUndefined();
  });

  it("returns the first route tile that became non-navigable", () => {
    const blocked = navigation({ blocked: ["2,0", "3,0"] });
    expect(findStaticallyBlockedRouteTile(blocked, { x: 0, y: 0 }, route, ground)).toEqual({ x: 2, y: 0 });
  });

  it("returns the tile behind a closed height edge, including the step out of the actor tile", () => {
    const closedFirst = navigation({ closedEdges: ["0,0>1,0"] });
    expect(findStaticallyBlockedRouteTile(closedFirst, { x: 0, y: 0 }, route, ground)).toEqual({ x: 1, y: 0 });
    const closedLater = navigation({ closedEdges: ["1,0>2,0"] });
    expect(findStaticallyBlockedRouteTile(closedLater, { x: 0, y: 0 }, route, ground)).toEqual({ x: 2, y: 0 });
  });

  it("lets an actor standing inside a newly blocked footprint walk out along its route", () => {
    const inside = navigation({ blocked: ["0,0"], closedEdges: ["0,0>1,0"] });
    expect(findStaticallyBlockedRouteTile(inside, { x: 0, y: 0 }, route, ground)).toBeUndefined();
  });

  it("does not edge-check water routes or non-adjacent steps", () => {
    const closed = navigation({ closedEdges: ["0,0>1,0", "1,0>2,0"] });
    expect(findStaticallyBlockedRouteTile(closed, { x: 0, y: 0 }, route, MovementTerrainType.Water)).toBeUndefined();
    expect(findStaticallyBlockedRouteTile(closed, { x: 0, y: 0 }, [{ x: 5, y: 0 }], ground)).toBeUndefined();
  });

  it("validates an unknown actor tile by tile navigability only", () => {
    const blocked = navigation({ blocked: ["2,0"], closedEdges: ["0,0>1,0"] });
    expect(findStaticallyBlockedRouteTile(blocked, undefined, route, ground)).toEqual({ x: 2, y: 0 });
  });
});
