import assert from "node:assert/strict";
import test from "node:test";
import { nativeH12BundlesCandidateWorld } from "../../worlds/native-h12-bundles-candidate.ts";

test("H-12 candidate pair retains the same paid neighbor, bank and duties across proposal order", () => {
  assert.throws(() => nativeH12BundlesCandidateWorld("forward", 0), /requires_derived_paid_neighbor_deadline/);
  const forward = nativeH12BundlesCandidateWorld("forward", 20);
  const reverse = nativeH12BundlesCandidateWorld("reverse", 20);
  assert.deepEqual({ ...forward, fixtureId: "pair", proposalOrder: "pair" },
    { ...reverse, fixtureId: "pair", proposalOrder: "pair" });
  assert.deepEqual(forward.constructionOrders?.map((site) => [site.fixtureActorId, site.actorName]),
    [["paid-neighbor-site", "Olival"]]);
  assert.deepEqual(forward.resourceStarts, [
    { playerNumber: 2, amounts: { food: 0, wood: 257, stone: 50, minerals: 0 } }
  ]);
  assert.deepEqual(forward.resourceGrants, []);
  assert.deepEqual(forward.events, []);
  assert.deepEqual(forward.initialOrders, []);
  assert.deepEqual(forward.stagedPaidNeighbor, { fixtureActorId: "paid-neighbor-site", deadlineTick: 20 });
});
