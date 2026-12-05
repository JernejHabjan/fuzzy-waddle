import assert from "node:assert/strict";
import test from "node:test";
import {
  H11_BOOTSTRAP_CANDIDATE_MAP,
  nativeH11BootstrapCandidateWorld
} from "../../worlds/native-h11-bootstrap-candidate.ts";

test("H-11 bootstrap candidate binds inherited factions and contains no seeded worker or income", () => {
  const world = nativeH11BootstrapCandidateWorld();
  assert.equal(H11_BOOTSTRAP_CANDIDATE_MAP, "AI Focused Economy (test only)");
  assert.equal(world.recoveryStart, "bootstrap");
  assert.deepEqual(world.existingActorBindings.map((entry) => [entry.owner, entry.actorName]), [
    [2, "Sandhold"], [2, "TivaraMacemanMale"], [1, "FrostForge"], [1, "SkaduweeMagicianFemale"]
  ]);
  assert.deepEqual(world.actors.map((entry) => [entry.fixtureActorId, entry.actorName, entry.owner]), [
    ["exhausted-source", "Tree1", null]
  ]);
  assert.deepEqual(world.sourceStocks, [{ fixtureActorId: "exhausted-source", amount: 0 }]);
  assert.deepEqual(world.initialOrders, []);
  assert.deepEqual(world.resourceGrants, []);
  assert.deepEqual(world.events, []);
});
