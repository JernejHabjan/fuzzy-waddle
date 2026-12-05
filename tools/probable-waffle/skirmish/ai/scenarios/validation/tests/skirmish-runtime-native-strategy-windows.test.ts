import assert from "node:assert/strict";
import { test } from "node:test";
import { nativeScenarioBindings, nativeScenarioFixture } from "../../registration/native-scenario-registration.ts";

test("raid proof checkpoints follow all authored raid and withdrawal commands", () => {
  for (const [id, checkpoints, branches] of [
    ["STRAT-02", [2000], ["air_raid", "boat_raid"]],
    ["STRAT-03", [2000, 2400], undefined],
    ["RAID-03", [2000, 2400], ["air_raid", "boat_raid", "reinforced"]]
  ] as const) {
    const binding = nativeScenarioBindings.cases[id];
    const fixture = nativeScenarioFixture(id);
    const branchMap = fixture.assertions[id].requiredNativeScenario.branchByVariant;
    assert.deepEqual(binding.evidenceCheckpoints, checkpoints);
    assert.deepEqual(binding.evidenceCheckpointBranches, branches);
    for (const variant of fixture.recipe.variants) {
      if (branches && !branches.some((branch) => branch === branchMap[variant.id])) continue;
      assert.ok(variant.presetWorld.controls.every((control) => control.applicationTick < checkpoints[0]));
      assert.ok(variant.presetWorld.events.every((event) => event.tick < checkpoints[0]));
    }
  }
});

test("STRAT-10 retains its combined-loss recovery horizon and can stop the intact control on offense", () => {
  const binding = nativeScenarioBindings.cases["STRAT-10"];
  const fixture = nativeScenarioFixture("STRAT-10");
  const branches = fixture.assertions["STRAT-10"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [800, 1200, 1600, 2000, 2400, 3000]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["intact"]);
  for (const variant of fixture.recipe.variants) {
    const losses = variant.presetWorld.events.filter((event) => event.id.startsWith("loss-"));
    if (branches[variant.id] === "intact") assert.equal(losses.length, 0);
    else {
      assert.equal(losses.length, 10);
      assert.ok(losses.every((event) => event.tick === 200));
    }
  }
});

test("STRAT-11 resource approach retains the original worker, source and deposit", () => {
  const fixture = nativeScenarioFixture("STRAT-11");
  const branches = fixture.assertions["STRAT-11"].requiredNativeScenario.branchByVariant;
  const resources = fixture.recipe.variants.filter((entry) => branches[entry.id] === "resource");
  assert.equal(resources.length, 2);
  for (const variant of resources) {
    const world = variant.presetWorld;
    const roles = new Set(world.actors.map((actor) => actor.fixtureActorId));
    for (const role of ["worker-0", "own-source", "own-deposit"]) assert.ok(roles.has(role));
    assert.ok(
      world.initialOrders.some(
        (order) =>
          order.workerFixtureActorId === "worker-0" && order.sourceFixtureActorId === "own-source" && order.kind === "gather"
      )
    );
  }
});

test("STRAT-04 proof checkpoints cover both noise cycles and the commitment window", () => {
  const binding = nativeScenarioBindings.cases["STRAT-04"];
  const fixture = nativeScenarioFixture("STRAT-04");
  const branches = fixture.assertions["STRAT-04"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [1200, 1600]);
  for (const variant of fixture.recipe.variants) {
    const controls = variant.presetWorld.controls;
    assert.ok(controls.every((control) => control.applicationTick <= 1000));
    if (branches[variant.id] !== "quiet") {
      assert.equal(controls.filter((control) => control.producerFixtureActorId === "noise-scout").length, 4);
    }
  }
});

test("STRAT-09 can stop viable comebacks after proof while keeping the elimination control", () => {
  const binding = nativeScenarioBindings.cases["STRAT-09"];
  const fixture = nativeScenarioFixture("STRAT-09");
  const branches = fixture.assertions["STRAT-09"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [1200, 1600, 2000, 2400, 3000]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["raid", "denial", "path_outage"]);
  for (const variant of fixture.recipe.variants) {
    const branch = branches[variant.id];
    const roles = new Set(variant.presetWorld.actors.map((actor) => actor.fixtureActorId));
    assert.ok(roles.has("main-target"));
    if (branch !== "unrecoverable") assert.ok(roles.has("enemy-army-observer"));
    for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker", "raid-bait"]) {
      assert.ok(!roles.has(role), `${variant.id}: ${role}`);
    }
    assert.ok(variant.presetWorld.initialOrders.every((order) => order.workerFixtureActorId !== "enemy-worker"));
    if (branch === "path_outage") {
      assert.ok(variant.presetWorld.routeOutages?.some((outage) => outage.throughTick === 800));
    }
    if (branch === "unrecoverable") {
      assert.equal(binding.evidenceCheckpointBranches.includes(branch), false);
      assert.ok(variant.presetWorld.events.some((event) => event.id === "loss-last-home"));
    }
  }
});

