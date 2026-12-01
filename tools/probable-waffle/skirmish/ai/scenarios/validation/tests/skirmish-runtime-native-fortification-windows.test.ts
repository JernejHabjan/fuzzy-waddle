import assert from "node:assert/strict";
import { test } from "node:test";
import { nativeScenarioBindings, nativeScenarioFixture } from "../../registration/native-scenario-registration.ts";

test("WALL-03 only stops its positive coverage branch after the route-control schedule", () => {
  const binding = nativeScenarioBindings.cases["WALL-03"];
  const fixture = nativeScenarioFixture("WALL-03");
  const branches = fixture.assertions["WALL-03"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [2400]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["coverage"]);
  for (const variant of fixture.recipe.variants.filter((entry) => branches[entry.id] === "coverage")) {
    assert.ok(variant.presetWorld.controls.every((control) => control.applicationTick < 2400));
    assert.ok(variant.presetWorld.events.every((event) => event.tick < 2400));
  }
});

test("H-27 keeps bidirectional native route probes and its defended controls", () => {
  const fixture = nativeScenarioFixture("H-27");
  const binding = nativeScenarioBindings.cases["H-27"];
  const branches = fixture.assertions["H-27"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [2400]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["uncovered"]);
  for (const variant of fixture.recipe.variants) {
    const roles = new Set(variant.presetWorld.actors.map((actor) => actor.fixtureActorId));
    assert.ok(roles.has("contact-group"));
    for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker"]) {
      assert.ok(!roles.has(role), `${variant.id}: ${role}`);
    }
    for (const role of ["worker-transit", "army-transit"]) {
      assert.deepEqual(
        variant.presetWorld.controls.filter((control) => control.producerFixtureActorId === role)
          .map((control) => control.applicationTick),
        [200, 1000, 1800, 2200]
      );
    }
    assert.ok(["uncovered", "defended", "unaffordable"].includes(branches[variant.id]));
  }
});

test("WALL-04 checks completed repairs only after the full route-probe schedule", () => {
  const fixture = nativeScenarioFixture("WALL-04");
  const binding = nativeScenarioBindings.cases["WALL-04"];
  const branches = fixture.assertions["WALL-04"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [2400, 3000]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["stairs_loss", "breach"]);
  for (const variant of fixture.recipe.variants) {
    const branch = branches[variant.id];
    if (!["stairs_loss", "breach"].includes(branch)) continue;
    const world = variant.presetWorld;
    const lostRole = branch === "breach" ? "perimeter-wall" : "perimeter-stair";
    assert.ok(world.events.some((event) => event.id === `loss-${lostRole}` && event.tick === 400));
    for (const role of ["worker-transit", "army-transit"]) {
      assert.deepEqual(
        world.controls.filter((control) => control.producerFixtureActorId === role)
          .map((control) => control.applicationTick),
        [200, 600, 1000, 1400, 1800, 2200]
      );
    }
  }
});

test("H-28 retains its budget and repair controls without the shared opponent economy", () => {
  const fixture = nativeScenarioFixture("H-28");
  const branches = fixture.assertions["H-28"].requiredNativeScenario.branchByVariant;
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    const roles = new Set(world.actors.map((actor) => actor.fixtureActorId));
    assert.ok(roles.has("contact-group") && roles.has("worker-transit") && roles.has("army-transit"));
    for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker"]) {
      assert.ok(!roles.has(role), `${variant.id}: ${role}`);
    }
    assert.ok(world.sourceStocks?.every((stock) => stock.amount === 0));
    for (const role of ["worker-transit", "army-transit"]) {
      assert.deepEqual(
        world.controls.filter((control) => control.producerFixtureActorId === role)
          .map((control) => control.applicationTick),
        [200, 1000, 1800, 2200]
      );
    }
    if (["changed_plan", "repair"].includes(branches[variant.id])) {
      assert.ok(world.events.some((event) => event.id === "loss-ai-wall" && event.tick === 1200));
    }
  }
});

test("WALL-05 checks shore and air outcomes after the full route-probe window", () => {
  const fixture = nativeScenarioFixture("WALL-05");
  const binding = nativeScenarioBindings.cases["WALL-05"];
  const branches = fixture.assertions["WALL-05"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [2400]);
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    assert.ok(world.controls.every((control) => control.applicationTick < 2400));
    if (branches[variant.id] === "shore") {
      assert.ok(world.controls.some((control) => control.id === "shore-egress" && control.applicationTick === 200));
    }
    if (branches[variant.id] === "air") {
      assert.ok(world.controls.some((control) => control.producerFixtureActorId === "air-threat"));
    }
  }
});

