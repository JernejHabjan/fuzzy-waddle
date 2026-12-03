import assert from "node:assert/strict";
import { test } from "node:test";
import { nativeScenarioBindings, nativeScenarioFixture } from "../../registration/native-scenario-registration.ts";
import { validNativeScenarioFixture } from "../skirmish-runtime-native-scenario-fixture.ts";

test("authority and priority bindings reject erased consumer faults and altered native premises", () => {
  for (const [id, branch, mutate] of [
    ["H-12", "permuted", (world) => (world.proposalOrder = "forward")],
    ["H-12", "paid_neighbor", (world) => (world.constructionOrders = [])],
    ["H-11", "infeasible", (world) => (world.sourceStocks = [])],
    ["H-11", "bootstrap", (world) => delete world.recoveryStart],
    ["H-30", "debug", (world) => delete world.brainFault],
    ["H-30", "mandatory", (world) => (world.brainFault.kind = "throw")],
    ["H-06", "rejected", (world) => delete world.receiptFault.contendQueue],
    ["H-07", "destroyed", (world) => delete world.receiptFault.destroyOutput],
    ["H-10", "below_capacity", (world) => world.receiptFault.maximumCommands++],
    ["H-10", "resumed", (world) => world.receiptFault.throughTick++],
    ["H-13", "new_identity", (world) => (world.controls = [])],
    ["H-13", "essential", (world) => (world.events = [])],
    ["H-14", "harmless", (world) => (world.controls = [])],
    ["H-15", "lethal", (world) => delete world.receiptFault.holdHistory],
    [
      "H-15",
      "resolved",
      (world) => (world.controls = world.controls.filter((control) => control.applicationTick < 1000))
    ]
  ] as const) {
    const fixture = nativeScenarioFixture(id),
      contract = fixture.assertions[id].requiredNativeScenario;
    const variant = fixture.recipe.variants.find((value) => contract.branchByVariant[value.id] === branch);
    assert.ok(variant);
    mutate(variant.presetWorld);
    assert.equal(validNativeScenarioFixture(fixture, id), false, `${id}:${branch}`);
  }
});

test("H-12 keeps only native bundle roles and a bounded proof window", () => {
  const fixture = nativeScenarioFixture("H-12"),
    contract = fixture.assertions["H-12"].requiredNativeScenario;
  assert.equal(contract.latestTick, 1800);
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    assert.deepEqual(
      world.actors.map((actor) => actor.fixtureActorId).sort(),
      [
        "own-deposit",
        "own-source",
        "ready-granary",
        "ready-house",
        "worker-0",
        "worker-1",
        "worker-2",
        "worker-3",
        "worker-4",
        "worker-5",
        "worker-7"
      ].sort()
    );
    assert.deepEqual(world.initialOrders, [
      { workerFixtureActorId: "worker-1", sourceFixtureActorId: "own-source", kind: "gather" }
    ]);
    assert.deepEqual(world.resourceStarts.find((entry) => entry.playerNumber === 2)?.amounts, {
      food: 300,
      wood: variant.id.endsWith("-acyclic") ? 460 : variant.id.includes("paid-neighbor") ? 481 : 439,
      stone: 100,
      minerals: 0
    });
    if (variant.id.includes("paid-neighbor"))
      assert.deepEqual(world.constructionOrders?.[0]?.builderFixtureActorIds, ["worker-7"]);
  }
});

test("H-10 checks complete native proof after receipt release for every capacity branch", () => {
  const fixture = nativeScenarioFixture("H-10");
  const binding = nativeScenarioBindings.cases["H-10"];
  const branches = fixture.assertions["H-10"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [1600, 2000, 2400]);
  assert.equal(binding.evidenceCheckpointBranches, undefined);
  assert.equal(fixture.recipe.variants.length, 4);
  for (const variant of fixture.recipe.variants) {
    assert.ok(binding.evidenceCheckpoints.some((tick) => tick > variant.presetWorld.receiptFault.throughTick));
    assert.equal(
      variant.presetWorld.receiptFault.maximumCommands,
      branches[variant.id] === "below_capacity" ? 127 : 128
    );
    assert.equal(variant.presetWorld.receiptFault.holdHistory, true);
    const roles = variant.presetWorld.actors.map((actor) => actor.fixtureActorId);
    assert.ok(roles.includes("authority-target"));
    assert.ok(roles.includes("worker-1") && roles.includes("own-source") && roles.includes("own-deposit"));
    assert.equal(roles.filter((role) => role.startsWith("stress-producer-")).length, 6);
    assert.deepEqual(
      roles.filter((role) => /^army-\d+$/.test(role)),
      ["army-0", "army-1"]
    );
    for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker"]) {
      assert.ok(!roles.includes(role), role);
    }
    assert.deepEqual(variant.presetWorld.initialOrders, [
      { workerFixtureActorId: "worker-1", sourceFixtureActorId: "own-source", kind: "gather" }
    ]);
  }
});

test("H-07 checks destroyed output after receipt release while retaining the living control horizon", () => {
  const binding = nativeScenarioBindings.cases["H-07"];
  const fixture = nativeScenarioFixture("H-07");
  const branches = fixture.assertions["H-07"].requiredNativeScenario.branchByVariant;
  assert.equal(binding.evidenceCheckpoints, undefined);
  assert.equal(binding.evidenceCheckpointBranches, undefined);
  assert.equal(binding.latestTick, 28);
  assert.equal(fixture.recipe.variants.length, 2);
  for (const variant of fixture.recipe.variants) {
    assert.equal(variant.presetWorld.receiptFault.throughTick, 26);
    if (branches[variant.id] === "destroyed") assert.equal(variant.presetWorld.receiptFault.destroyOutput, true);
    else assert.equal(variant.presetWorld.receiptFault.destroyOutput, undefined);
  }
});

test("H-14 proof checkpoints follow the complete harmless-scout and supply-noise schedule", () => {
  const fixture = nativeScenarioFixture("H-14");
  const binding = nativeScenarioBindings.cases["H-14"];
  assert.deepEqual(binding.evidenceCheckpoints, [2000, 2400]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["harmless", "supply_noise"]);
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    assert.equal(world.controls.filter((control) => control.id.startsWith("noise-")).length, 6);
    assert.ok(world.controls.every((control) => control.applicationTick < binding.evidenceCheckpoints[0]));
    assert.ok(world.events.every((event) => event.tick < binding.evidenceCheckpoints[0]));
  }
});

test("H-15 only stops early after the resolved threat withdraws and the held receipt is released", () => {
  const binding = nativeScenarioBindings.cases["H-15"];
  const fixture = nativeScenarioFixture("H-15");
  const branches = fixture.assertions["H-15"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [2000]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["resolved"]);
  for (const variant of fixture.recipe.variants.filter((entry) => branches[entry.id] === "resolved")) {
    const world = variant.presetWorld;
    assert.equal(world.controls.filter((control) => control.id.startsWith("lethal-withdraw-")).length, 16);
    assert.ok(world.controls.every((control) => control.applicationTick < 2000));
    assert.ok(world.receiptFault.throughTick < 2000);
  }
});

test("H-13 retains its budget premises without the shared opponent economy", () => {
  const fixture = nativeScenarioFixture("H-13");
  const branches = fixture.assertions["H-13"].requiredNativeScenario.branchByVariant;
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    const roles = new Set(world.actors.map((entry) => entry.fixtureActorId));
    for (const role of [
      "budget-base-0",
      "budget-base-1",
      "budget-base-2",
      "authority-target",
      "worker-1",
      "own-source"
    ]) {
      assert.ok(roles.has(role), `${variant.id}: ${role}`);
    }
    for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker"]) {
      assert.ok(!roles.has(role), `${variant.id}: ${role}`);
    }
    assert.ok(world.initialOrders.every((order) => order.workerFixtureActorId !== "enemy-worker"));
    if (branches[variant.id] === "new_identity")
      assert.ok(world.controls.some((entry) => entry.id === "ordinary-new-base"));
    if (branches[variant.id] === "essential")
      assert.ok(world.events.some((entry) => entry.id === "loss-essential-house"));
  }
});

test("H-06/H-07 keep the receipt fault active through their focused native production demand", () => {
  for (const id of ["H-06", "H-07"]) {
    const fixture = nativeScenarioFixture(id),
      identities = new Map();
    assert.equal(fixture.recipe.variants.length, 2);
    for (const variant of fixture.recipe.variants) {
      assert.equal(variant.presetWorld.requireFactionRoster, true);
      assert.equal(variant.presetWorld.receiptFault.commandKind, "production");
      const branch = fixture.assertions[id].requiredNativeScenario.branchByVariant[variant.id];
      assert.equal(variant.presetWorld.receiptFault.throughTick, id === "H-06" && branch === "rejected" ? 8 : 26);
      if (id === "H-06") assert.equal(variant.checkpointTicks.at(-1), 30);
      assert.equal(
        variant.presetWorld.actors.filter((actor) => actor.fixtureActorId.startsWith("army-")).length,
        2,
        `${id}/${variant.id}: keep a real native production demand reachable`
      );
      identities.set(variant.aiFaction, [...(identities.get(variant.aiFaction) ?? []), variant.presetWorld.fixtureId]);
      if (id === "H-06" && branch === "rejected") assert.equal(variant.presetWorld.receiptFault.contendQueue, true);
      if (id === "H-07" && branch === "destroyed") assert.equal(variant.presetWorld.receiptFault.destroyOutput, true);
    }
    for (const fixtureIds of identities.values()) assert.equal(new Set(fixtureIds).size, 1);
  }
});
