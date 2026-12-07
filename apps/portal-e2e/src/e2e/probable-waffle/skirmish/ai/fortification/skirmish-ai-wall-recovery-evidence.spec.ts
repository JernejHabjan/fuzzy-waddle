import { expect, test } from "@playwright/test";
import { nativeUniqueWallRecovery, nativeWallDefenderRepositioned } from "./skirmish-ai-wall-recovery-evidence";

/** Synthetic reader facts, not a native recovery episode. */
test("WALL-04 binds one actual charged replacement to its completed site", () => {
  const charge = { kind: "construction_authority", tick: 410, sequence: 4, construction: {
    kind: "resource", operation: "start_charge", status: "returned", sceneActive: true,
    snapshotRestoreInProgress: false, nestedEmission: false, balanceMatches: true, callbackCount: 1,
    clockTick: 410, ownerArgument: 2, site: { actorId: "replacement", playerNumber: 2, canonicalObjectName: "Wall" },
    configuredCost: { stone: 15 }, requested: { stone: 15 }
  } };
  const node = { siteId: "replacement", fact: { tick: 405, sequence: 3 }, charge: { sequence: 4 }, completionTick: 420, completionSequence: 5 };
  const check = (facts: unknown[], nodes: unknown[] = [node]) =>
    nativeUniqueWallRecovery({ capture: { playerNumber: 2, facts } } as never, nodes as never, "Wall", 400);
  expect(check([charge])).toBe(true);
  expect(check([charge, { ...charge, sequence: 5 }])).toBe(false);
  expect(check([charge], [{ ...node, siteId: "other" }])).toBe(false);
  expect(check([{ ...charge, construction: { ...charge.construction, requested: { stone: 0 } } }])).toBe(false);
  expect(check([{ ...charge, tick: 400 }])).toBe(false);
});

test("WALL-04 requires the original defender to leave its old tile after the loss", () => {
  const movement = (x: number) => ({ observations: [
    { tick: 405, spatial: { phase: "started", actualTile: { x: 1, y: 1 } } },
    { tick: 410, spatial: { phase: "arrived", actualTile: { x, y: 1 } } }
  ] });
  const check = (x: number) => nativeWallDefenderRepositioned({
    roles: { "ranged-probe": "defender" }, arrived: (id: string) => id === "defender" ? [movement(x)] : []
  } as never, 400);
  expect(check(2)).toBe(true);
  expect(check(1)).toBe(false);
  expect(nativeWallDefenderRepositioned({ roles: {}, arrived: () => [movement(2)] } as never, 400)).toBe(false);
});
