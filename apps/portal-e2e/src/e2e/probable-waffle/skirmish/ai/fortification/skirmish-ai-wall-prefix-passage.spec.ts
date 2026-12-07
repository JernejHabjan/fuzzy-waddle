import { expect, test } from "@playwright/test";
import { nativeAppliedWallPrefixes, nativeWallPrefixPassageFailures, wallControlTargetsOpening } from "./skirmish-ai-wall-prefix-passage";

/** Synthetic reader controls; no crossing or reachability is inferred from endpoints alone. */
test("WALL-02 binds friendly and hostile destinations to opposite sides of the declared opening", () => {
  const route = { from: { x: 100, y: 200 }, to: { x: 300, y: 400 } };
  const move = (worldPosition: { x: number; y: number }) => ({ action: { kind: "move", worldPosition } });
  expect(wallControlTargetsOpening(move(route.to) as never, route as never, false)).toBe(true);
  expect(wallControlTargetsOpening(move(route.from) as never, route as never, false)).toBe(false);
  expect(wallControlTargetsOpening(move(route.from) as never, route as never, true)).toBe(true);
  expect(wallControlTargetsOpening(move(route.to) as never, route as never, true)).toBe(false);
  expect(nativeWallPrefixPassageFailures({ capture: undefined, opponent: undefined } as never,
    { actors: [], controls: [], protectedRoutes: [] } as never, "army-transit", 10)).toEqual([
    "fortification_prefix_opening_passage_unproved:army-transit"
  ]);
});


test("WALL-02 keeps distinct applied wall prefixes in actual authority order", () => {
  const placement = (commandId: string, siteId: string, sequence: number, tick: number) => ({
    kind: "spatial_authority", sequence, tick, spatial: { kind: "placement", legal: true,
      site: { actorId: siteId, canonicalObjectName: "Wall" }, command: { execution: { commandId } } }
  });
  const applied = (commandId: string, siteId: string, sequence: number, tick: number) => ({
    kind: "outcome", sequence, tick, outcome: { kind: "applied", commandId, worldLinkIds: [siteId] }
  });
  const first = applied("a", "wall-a", 2, 10), second = applied("b", "wall-b", 4, 10);
  expect(nativeAppliedWallPrefixes([placement("a", "wall-a", 1, 10), first,
    placement("b", "wall-b", 3, 10), second] as never).map((fact) => fact.sequence)).toEqual([2, 4]);
  expect(nativeAppliedWallPrefixes([placement("a", "wall-a", 1, 10), applied("a", "other", 2, 10)] as never)).toEqual([]);
  expect(nativeAppliedWallPrefixes([placement("a", "wall-a", 1, 10), first, first] as never)).toEqual([]);
});


test("WALL-02 cannot credit a crossing between simultaneous applied prefixes", () => {
  const context = { capture: { playerNumber: 2, frontiers: { closedThroughTick: 30 } }, opponent: undefined };
  const preset = { actors: [{ fixtureActorId: "worker-transit", owner: 2 }], controls: [], protectedRoutes: [
    { id: "worker-service", playerNumber: 2, from: { x: 32, y: 16 }, to: { x: 64, y: 32 } }
  ] };
  expect(nativeWallPrefixPassageFailures(context as never, preset as never, "worker-transit", 10, false, 10)).toEqual([
    "fortification_prefix_opening_passage_unproved:worker-transit"
  ]);
});
