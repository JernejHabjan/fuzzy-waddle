import { expect, test } from "@playwright/test";
import { nativeWallFinalPassageFailures, wallControlTargetsOpening } from "./skirmish-ai-wall-final-passage";

/** Synthetic reader controls; no crossing or reachability is inferred from endpoints alone. */
test("WALL-02 binds friendly and hostile destinations to opposite sides of the declared opening", () => {
  const route = { from: { x: 100, y: 200 }, to: { x: 300, y: 400 } };
  const move = (worldPosition: { x: number; y: number }) => ({ action: { kind: "move", worldPosition } });
  expect(wallControlTargetsOpening(move(route.to) as never, route as never, false)).toBe(true);
  expect(wallControlTargetsOpening(move(route.from) as never, route as never, false)).toBe(false);
  expect(wallControlTargetsOpening(move(route.from) as never, route as never, true)).toBe(true);
  expect(wallControlTargetsOpening(move(route.to) as never, route as never, true)).toBe(false);
  expect(nativeWallFinalPassageFailures({ capture: undefined, opponent: undefined } as never,
    { actors: [], controls: [], protectedRoutes: [] } as never, "army-transit", 10)).toEqual([
    "fortification_final_opening_passage_unproved:army-transit"
  ]);
});
