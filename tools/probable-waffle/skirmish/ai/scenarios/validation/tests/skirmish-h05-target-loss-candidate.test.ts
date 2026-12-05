import assert from "node:assert/strict";
import test from "node:test";
import { H05_TARGET_LOSS_CANDIDATE_MAP, nativeH05TargetLossCandidateWorld } from
  "../../worlds/native-h05-target-loss-candidate.ts";

test("H-05 candidate pins the native loss to the original fighter's applied attack", () => {
  assert.throws(() => nativeH05TargetLossCandidateWorld(0), /requires_derived_loss_deadline/);
  const world = nativeH05TargetLossCandidateWorld(10);
  assert.equal(H05_TARGET_LOSS_CANDIDATE_MAP, "AI Focused Economy (test only)");
  assert.deepEqual(world.existingActorBindings.map((entry) => [entry.owner, entry.actorName]), [
    [2, "Sandhold"], [2, "TivaraMacemanMale"], [1, "FrostForge"], [1, "SkaduweeMagicianFemale"]
  ]);
  assert.deepEqual(world.actors.map((entry) => [entry.fixtureActorId, entry.owner, entry.actorName]), [
    ["authority-target", 1, "WorkMill"], ["release-alternative", 1, "WorkMill"]
  ]);
  assert.deepEqual(world.events, [{ id: "loss-optional-purpose", tick: 10, kind: "destroy_owned_actor", owner: 1,
    objectName: "WorkMill", fixtureActorId: "authority-target",
    attackTrigger: { attackerFixtureActorId: "original-fighter" } }]);
  assert.deepEqual(world.controls, []);
  assert.deepEqual(world.initialOrders, []);
  assert.deepEqual(world.resourceGrants, []);
});
