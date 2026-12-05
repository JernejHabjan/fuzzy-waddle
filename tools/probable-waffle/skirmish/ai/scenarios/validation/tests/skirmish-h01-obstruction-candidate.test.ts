import assert from "node:assert/strict";
import test from "node:test";
import { H01_OBSTRUCTION_CANDIDATE_MAP, nativeH01ObstructionCandidateWorld } from
  "../../worlds/native-h01-obstruction-candidate.ts";

test("H-01 candidate pins the original fighter, objective and deadline-triggered door", () => {
  assert.throws(() => nativeH01ObstructionCandidateWorld(0), /requires_derived_open_deadline/);
  const world = nativeH01ObstructionCandidateWorld(20);
  assert.equal(H01_OBSTRUCTION_CANDIDATE_MAP, "AI Focused Economy (test only)");
  assert.deepEqual(world.existingActorBindings.map((entry) => [entry.owner, entry.actorName]), [
    [2, "Sandhold"], [2, "TivaraMacemanMale"], [1, "FrostForge"], [1, "SkaduweeMagicianFemale"]
  ]);
  assert.deepEqual(world.events, [{ id: "loss-recovery-door", tick: 20, kind: "destroy_owned_actor", owner: 2,
    objectName: "Wall", fixtureActorId: "recovery-door",
    recoveryTrigger: { actorFixtureActorId: "army-0", targetFixtureActorId: "mission-target" } }]);
  assert.equal(world.terrainPatches.some((patch) => patch.x === 9 && patch.y === 8), false);
  assert.deepEqual(world.controls, []);
  assert.deepEqual(world.initialOrders, []);
  assert.deepEqual(world.resourceGrants, []);
});
