import { expect, test } from "@playwright/test";
import { nativeWallAirDefense, nativeWallShoreEgress } from "./skirmish-ai-wall-domain-evidence";

/** Synthetic reader facts; these do not demonstrate native air or shore access. */
function airContext(canTargetAir = true, targetFlying = true, appliedAmount = 5) {
  const actor = { actorId: "defender", playerNumber: 2, alive: true, indexed: true };
  const target = { actorId: "flyer", playerNumber: 1, objectName: "flyer" };
  const weapon = { weaponType: "bow", minRange: 0, range: 2, damage: 5, damageType: 0, cooldown: 1000,
    delays: { fire: 0, hit: 50 }, projectile: null, canTargetAir };
  const operation = { actor, target, weapon, distance: 1, highGroundRangeBonus: 0, targetFlying, stunned: false,
    clockTick: 10, sceneActive: true, snapshotRestoreInProgress: false, gaps: [] };
  return { roles: { "air-threat": "flyer" }, frames: [], facts: [
    { kind: "native_combat", tick: 10, sequence: 1, operation: { ...operation, kind: "attack_requested" } },
    { kind: "native_combat", tick: 10, sequence: 2, operation: { ...operation, kind: "attack_committed" } },
    { kind: "native_damage", tick: 11, sequence: 3, damage: { initiator: actor, target, amount: 5, appliedAmount,
      damageType: 0, damageTick: 11, sceneActive: true, targetInCaptureScene: true,
      initiatorInCaptureScene: true, snapshotRestoreInProgress: false } }
  ] };
}

test("WALL-05 requires applied compatible damage to the actual flying threat", () => {
  expect(nativeWallAirDefense(airContext() as never)).toBe(true);
  expect(nativeWallAirDefense(airContext(false) as never)).toBe(false);
  expect(nativeWallAirDefense(airContext(true, false) as never)).toBe(false);
  expect(nativeWallAirDefense(airContext(true, true, 0) as never)).toBe(false);
  expect(nativeWallAirDefense({ ...airContext(), roles: {} } as never)).toBe(false);
});

test("WALL-05 cannot count a shore control before the last wall prefix", () => {
  const context = { roles: { "shore-transit": "worker" }, capture: { playerNumber: 2, facts: [], frontiers: { closedThroughTick: 800 } } };
  const preset = { protectedRoutes: [{ id: "shore-egress", playerNumber: 2,
    from: { x: 32, y: 16 }, to: { x: 64, y: 32 } }], controls: [{ id: "shore-egress",
    producerFixtureActorId: "shore-transit", applicationTick: 200, action: { kind: "move", worldPosition: { x: 64, y: 32 } } }] };
  expect(nativeWallShoreEgress(context as never, preset as never, 200)).toBe(false);
  expect(nativeWallShoreEgress(context as never, preset as never, 100)).toBe(false);
});
