import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validProductionCompositionPair } from "../skirmish-runtime-production-composition-fixture.ts";
import { validateManifest } from "../skirmish-matrix-fixtures.ts";
import { validateEvidenceStopAssertions } from "../skirmish-runtime-recipe-metadata.ts";
import { fileURLToPath } from "node:url";

const fixture = JSON.parse(
  readFileSync(
    new URL("../../../testing/fixtures/native/production/production-composition-native-gameplay.json", import.meta.url),
    "utf8"
  )
);
const requirement = fixture.assertions["PRO-04"];

test("ready and paid-queue production pairs validate independently for both factions", () => {
  assert.equal(validProductionCompositionPair(fixture.recipe, requirement, "PRO-04"), true);
  const manifest = JSON.parse(
    readFileSync(new URL("../../../testing/fixtures/skirmish-scenario-manifest.json", import.meta.url), "utf8")
  );
  validateManifest(manifest, fileURLToPath(new URL("../../../testing/fixtures/", import.meta.url)));
  assert.equal(
    manifest.rows.find((row) => row.id === "PRO-04").fixture,
    "native/production/production-composition-native-gameplay.json"
  );
});

test("composition controls cannot change resources, unrelated actors, queues or the branch contract", () => {
  const mutations = [
    (copy) => {
      copy.recipe.variants[1].presetWorld.resourceStarts[0].amounts.food += 1;
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.actors[0].position.x += 1;
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.actors.find((actor) => actor.fixtureActorId === "housing-3").actorName =
        "TivaraSlingshotFemale";
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.actors.find((actor) => actor.fixtureActorId === "housing-3").owner = 1;
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.actors.splice(
        copy.recipe.variants[1].presetWorld.actors.findIndex((actor) => actor.fixtureActorId === "housing-3"),
        1
      );
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.actors.push(copy.recipe.variants[1].presetWorld.actors[0]);
    },
    (copy) => {
      copy.recipe.variants[0].presetWorld.queues.push({
        producerFixtureActorId: "producer-1",
        actorName: "TivaraMacemanMale",
        count: 2
      });
    },
    (copy) => {
      copy.recipe.variants[1].productionCompositionBranch = "fill_deficit";
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.researchQueues = [
        { producerFixtureActorId: "producer-1", researchType: "tivaraMacemanUpgradeLevel2" }
      ];
    },
    (copy) => {
      copy.recipe.variants[1].seed += 1;
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.existingActorBindings = [];
    },
    (copy) => {
      copy.recipe.variants[0].presetWorld.requireFactionRoster = false;
    },
    (copy) => {
      copy.recipe.variants[1].humanFaction = "Tivara";
    },
    (copy) => {
      copy.recipe.variants.pop();
    }
  ];
  for (const mutate of mutations) {
    const copy = structuredClone(fixture);
    mutate(copy);
    assert.equal(validProductionCompositionPair(copy.recipe, copy.assertions["PRO-04"], "PRO-04"), false);
  }
});

test("composition accounts for the normal starting soldier and keeps producers inside the established test area", () => {
  for (const variant of fixture.recipe.variants) {
    const preset = variant.presetWorld;
    assert.equal(preset.existingActorBindings.length, 1);
    assert.equal(preset.existingActorBindings[0].fixtureActorId, "starting-army");
    assert.equal(
      preset.actors.some((actor) => actor.fixtureActorId === "army-10"),
      false
    );
    for (const role of ["producer-1", "producer-2"]) {
      const actor = preset.actors.find((actor) => actor.fixtureActorId === role);
      assert.deepEqual(actor.position, { x: 800, y: role === "producer-1" ? 848 : 1152, z: 0 });
    }
  }
});

test("queue provenance requires two distinct paid producers in its own seeded-control pair", () => {
  for (const mutate of [
    (copy) => {
      copy.recipe.variants[1].presetWorld.queues.pop();
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.queues[1].producerFixtureActorId = "missing-producer";
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.queues[1].producerFixtureActorId = "housing";
    },
    (copy) => {
      copy.recipe.variants[1].presetWorld.queues[1].actorName = "TivaraSlingshotFemale";
    },
    (copy) => {
      copy.recipe.variants[1].seed += 1;
    }
  ]) {
    const copy = structuredClone(fixture);
    mutate(copy);
    assert.equal(validProductionCompositionPair(copy.recipe, copy.assertions["PRO-04"], "PRO-04"), false);
  }
});

test("malformed deadlines, a missing faction product and early stop cannot shorten absence proof", () => {
  for (const change of [
    { latestTick: 46 },
    { stableForTicks: 0 },
    { stableForTicks: 45 },
    { additionalUnitCount: 1 },
    { targetMilitaryCount: 2 }
  ]) {
    assert.equal(
      validProductionCompositionPair(
        fixture.recipe,
        { ...requirement, requiredProductionComposition: { ...requirement.requiredProductionComposition, ...change } },
        "PRO-04"
      ),
      false
    );
  }
  const copy = structuredClone(fixture);
  copy.recipe.variants[0].evidenceStop = { earliestTick: 10, stableForTicks: 10 };
  assert.equal(validProductionCompositionPair(copy.recipe, copy.assertions["PRO-04"], "PRO-04"), false);
  assert.throws(() => validateEvidenceStopAssertions(copy), /runtime_recipe_evidence_stop_unsafe/);
});
