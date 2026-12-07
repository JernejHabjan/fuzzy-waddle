import { expect, test } from "@playwright/test";
import { nativeWallElevatedImpact } from "./skirmish-ai-wall-elevated-impact";

/** Synthetic reader facts exercise attribution and position, not a physical match. */
function context() {
  const actor = { actorId: "ranged", playerNumber: 2, active: true, alive: true, indexed: true, finished: true };
  const target = { actorId: "target", playerNumber: 1, objectName: "target" };
  const weapon = { weaponType: "bow", minRange: 0, range: 2, damage: 5, damageType: 0,
    cooldown: 1000, delays: { fire: 0, hit: 50 }, projectile: null, canTargetAir: false };
  const operation = { actor, target, weapon, distance: 1, highGroundRangeBonus: 0, targetFlying: false,
    stunned: false, clockTick: 20, sceneActive: true, snapshotRestoreInProgress: false, gaps: [] };
  const requested = { kind: "native_combat", tick: 20, sequence: 2, operation: { ...operation, kind: "attack_requested" } };
  const committed = { kind: "native_combat", tick: 20, sequence: 3, operation: { ...operation, kind: "attack_committed" } };
  const impact = { kind: "native_damage", tick: 21, sequence: 4, damage: { initiator: actor, target, amount: 5,
    appliedAmount: 5, damageType: 0, damageTick: 21, sceneActive: true, targetInCaptureScene: true,
    initiatorInCaptureScene: true, snapshotRestoreInProgress: false } };
  const interval = { closedFromTick: 20, closedThroughTick: 21,
    actors: [{ identity: actor, position: { x: 1, y: 1, z: 64 }, tile: { x: 1, y: 1 } }] };
  const arrival = { sequence: 1, tick: 19, spatial: { phase: "arrived", actualTile: { x: 1, y: 1 } } };
  return { roles: { "ranged-probe": "ranged", "contact-group": "target" }, frames: [], facts: [requested, committed, impact],
    capture: { frontiers: { intervals: [interval] } }, arrived: () => [{ observations: [arrival] }] };
}

test("WALL-03 requires original applied legal impact from the physically reached elevated post", () => {
  const base = context();
  expect(nativeWallElevatedImpact(base as never)).toBe(true);
  expect(nativeWallElevatedImpact({ ...base, roles: { ...base.roles, "contact-group": "other" } } as never)).toBe(false);
  expect(nativeWallElevatedImpact({ ...base, facts: base.facts.map((fact) => fact.kind === "native_damage"
    ? { ...fact, damage: { ...fact.damage!, appliedAmount: 0 } } : fact) } as never)).toBe(false);
  expect(nativeWallElevatedImpact({ ...base, arrived: () => [] } as never)).toBe(false);
  expect(nativeWallElevatedImpact({ ...base, capture: { frontiers: { intervals: [{
    ...base.capture.frontiers.intervals[0], actors: [{ ...base.capture.frontiers.intervals[0]!.actors[0]!,
      position: { x: 1, y: 1, z: 0 } }] }] } } } as never)).toBe(false);
});
