import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validProductionCapacityPair } from "../skirmish-runtime-production-capacity-fixture.ts";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../testing/fixtures/native/production/production-capacity-native-gameplay.json", import.meta.url),
    "utf8"
  )
);

function pairedFixture() {
  const paired = structuredClone(fixture);
  const subject = paired.recipe.variants[0];
  subject.role = "subject";
  subject.pairId = "tivara-capacity";
  const control = structuredClone(subject);
  control.id = "tivara-capacity-control";
  control.role = "control";
  control.productionCapacityBranch = "already_sufficient";
  control.presetWorld.actors.push({
    fixtureActorId: "producer-2",
    actorName: "AnkGuard",
    owner: 2,
    position: { x: 1000, y: 1150, z: 0 }
  });
  paired.recipe.variants.push(control);
  return paired;
}

test("focused production capacity fixture validates cleanly", () => {
  for (const id of fixture.scenarioIds) {
    assert.equal(validProductionCapacityPair(fixture.recipe, fixture.assertions[id], id), true);
  }
});

test("a different control balance cannot masquerade as a capacity control", () => {
  const changed = pairedFixture();
  changed.recipe.variants[1].presetWorld.resourceGrants[0].amounts.food += 1;
  assert.equal(validProductionCapacityPair(changed.recipe, changed.assertions["PRO-01"], "PRO-01"), false);
});

test("an unrelated control actor cannot masquerade as the single causal difference", () => {
  const changed = pairedFixture();
  changed.recipe.variants[1].presetWorld.actors.push({
    fixtureActorId: "extra-worker",
    actorName: "TivaraWorkerMale",
    owner: 2,
    position: { x: 800, y: 640, z: 0 }
  });
  assert.equal(validProductionCapacityPair(changed.recipe, changed.assertions["PRO-01"], "PRO-01"), false);
});

test("a research seed cannot become an undeclared capacity-pair variable", () => {
  const changed = pairedFixture();
  changed.recipe.variants[1].presetWorld.researchQueues = [
    { producerFixtureActorId: "producer-1", researchType: "tivaraMacemanUpgradeLevel2" }
  ];
  assert.equal(validProductionCapacityPair(changed.recipe, changed.assertions["PRO-01"], "PRO-01"), false);
});
