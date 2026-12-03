import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validProductionContracts } from "../skirmish-runtime-production-contract-fixture.ts";
import { validateRuntimeRecipeMetadata } from "../skirmish-runtime-recipe-metadata.ts";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../testing/fixtures/native/production/production-authority-native-gameplay.json", import.meta.url),
    "utf8"
  )
);

test("registers the focused Tivara branches with explicit actor roles and no injected planner state", () => {
  validateRuntimeRecipeMetadata(fixture.recipe);
  assert.equal(fixture.recipe.variants.length, 5);
  for (const id of fixture.scenarioIds)
    assert.equal(validProductionContracts(fixture.recipe, fixture.assertions[id], id), true);
  for (const variant of fixture.recipe.variants) {
    assert.equal(variant.presetWorld.requireFactionRoster, true);
    assert.equal(variant.repetitions, undefined);
    assert.equal(variant.evidenceStop, undefined);
    assert.ok(!JSON.stringify(variant.presetWorld).includes("assessment"));
  }
});

test("paired physical inputs retain identical resources, actors and controls except the named producer position", () => {
  const groups = new Map();
  for (const variant of fixture.recipe.variants.filter((variant) => variant.pairId)) {
    groups.set(variant.pairId, [...(groups.get(variant.pairId) ?? []), variant]);
  }
  for (const pair of groups.values()) {
    const canonical = (variant) => ({
      actors: variant.presetWorld.actors.map((actor) =>
        variant.scenarioIds[0] === "PRO-06" && actor.fixtureActorId === "producer"
          ? { ...actor, position: null }
          : actor
      ),
      resources: variant.presetWorld.resourceStarts,
      grants: variant.presetWorld.resourceGrants,
      controls: variant.presetWorld.controls
    });
    assert.deepEqual(canonical(pair[0]), canonical(pair[1]));
  }
});

test("PRO-07 retires the cancel-pending-refund browser world and keeps one minimal shared-contention world without Granary", () => {
  const refundVariants = fixture.recipe.variants.filter((variant) => variant.id.endsWith("cancel-pending-refund"));
  assert.equal(refundVariants.length, 0);
  const contention = fixture.recipe.variants.filter((entry) => entry.id.endsWith("shared-contention"));
  assert.equal(contention.length, 1);
  for (const variant of contention) {
    const preset = variant.presetWorld;
    const contract = fixture.assertions["PRO-07"].requiredProductionContracts[variant.id];
    const target = preset.actors.find(
      (actor) => actor.fixtureActorId === preset.productionRallies[0].targetFixtureActorId
    );
    const producer = preset.actors.find((actor) => actor.fixtureActorId === "producer");
    assert.equal(contract.usefulRallyActorRole, target.fixtureActorId);
    assert.equal(target.owner, producer.owner);
    assert.equal(target.actorName, "Olival");
    assert.equal(
      preset.actors.some((actor) => actor.actorName === "Granary"),
      false
    );
    assert.equal(
      preset.actors.some((actor) => actor.actorName === "TivaraGranary"),
      true
    );
    assert.equal(preset.actors.length, 16);
    assert.equal(target.position.x, producer.position.x);
    assert.equal(preset.events[0].tick, 46);
    assert.equal(contract.latestTick, 93);
    assert.equal(contract.stableForTicks, 20);
    assert.equal(variant.timing.researchTimeMs, 1000);
    assert.equal(variant.timing.trainingTimeMs, 1000);
  }
});
