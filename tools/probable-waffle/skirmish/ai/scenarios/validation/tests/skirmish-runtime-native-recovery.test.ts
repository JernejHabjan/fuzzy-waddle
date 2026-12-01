import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { nativeScenarioBindings, nativeScenarioFixture } from "../../registration/native-scenario-registration.ts";
import { validNativeScenarioFixture } from "../skirmish-runtime-native-scenario-fixture.ts";

test("H-25 probes positive recovery only after all repeated pressure commands", () => {
  const binding = nativeScenarioBindings.cases["H-25"];
  const fixture = nativeScenarioFixture("H-25");
  const branches = fixture.assertions["H-25"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [3000]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["alternative", "changed_force"]);
  for (const variant of fixture.recipe.variants) {
    const controls = variant.presetWorld.controls.filter((control) => control.producerFixtureActorId.startsWith("pressure-"));
    assert.equal(controls.length, 48);
    assert.equal(Math.max(...controls.map((control) => control.applicationTick)), 2400);
    if (branches[variant.id] === "no_alternative")
      assert.equal(binding.evidenceCheckpointBranches.includes(branches[variant.id]), false);
  }
});

test("recovery proof checkpoints respect early and late obstruction releases", () => {
  for (const id of ["H-01", "H-04"]) {
    const binding = nativeScenarioBindings.cases[id];
    const fixture = nativeScenarioFixture(id);
    const branches = fixture.assertions[id].requiredNativeScenario.branchByVariant;
    assert.deepEqual(binding.evidenceCheckpoints, [800, 1200, 1600, 2000, 3000]);
    for (const variant of fixture.recipe.variants) {
      const expectedRelease = ["clears_early", "relevant_child"].includes(branches[variant.id]) ? 400 : 2400;
      assert.equal(variant.presetWorld.events.find((event) => event.id === "loss-recovery-door")?.tick, expectedRelease);
      assert.ok(binding.evidenceCheckpoints.some((tick) => tick > expectedRelease));
    }
  }
});

test("blocked recovery keeps the original actor, door and independent income without an opponent economy", () => {
  for (const id of ["H-01", "H-02", "H-04"]) {
    const fixture = nativeScenarioFixture(id);
    const branches = fixture.assertions[id].requiredNativeScenario.branchByVariant;
    for (const variant of fixture.recipe.variants) {
      const world = variant.presetWorld;
      const roles = new Set(world.actors.map((actor) => actor.fixtureActorId));
      for (const role of ["army-0", "mission-target", "recovery-door", "worker-1"]) {
        assert.ok(roles.has(role), `${variant.id}: ${role}`);
      }
      for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker"]) {
        assert.ok(!roles.has(role), `${variant.id}: ${role}`);
      }
      assert.ok(world.initialOrders.every((order) => order.workerFixtureActorId !== "enemy-worker"));
      if (id === "H-04" && branches[variant.id] === "income_parent") {
        assert.ok(roles.has("blocked-source") && roles.has("unrelated-field"));
      } else {
        assert.ok(roles.has("own-source"));
      }
    }
  }
});

test("false-progress proof follows the complete motion and obstruction schedule", () => {
  const binding = nativeScenarioBindings.cases["H-02"];
  const fixture = nativeScenarioFixture("H-02");
  assert.deepEqual(binding.evidenceCheckpoints, [3000]);
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    assert.equal(world.events.find((event) => event.id === "loss-recovery-door")?.tick, 2400);
    assert.equal(world.controls.filter((control) => control.id.startsWith("recovery-")).length, 6);
    assert.ok(world.controls.every((control) => control.applicationTick <= 1200));
  }
});

test("optional release retains the full original decision deadline before stopping", () => {
  const binding = nativeScenarioBindings.cases["H-05"];
  const fixture = nativeScenarioFixture("H-05");
  assert.deepEqual(binding.evidenceCheckpoints, [2000, 2400]);
  for (const variant of fixture.recipe.variants) {
    assert.ok(variant.presetWorld.events.some((event) => event.id === "loss-optional-purpose" && event.tick === 400));
    assert.ok(!variant.presetWorld.receiptFault || variant.presetWorld.receiptFault.throughTick < 2000);
    const roles = new Set(variant.presetWorld.actors.map((actor) => actor.fixtureActorId));
    assert.ok(roles.has("authority-target") && roles.has("release-alternative"));
    for (const role of ["enemy-producer", "enemy-deposit", "enemy-source", "enemy-worker"]) {
      assert.ok(!roles.has(role), `${variant.id}: ${role}`);
    }
    assert.ok(variant.presetWorld.initialOrders.every((order) => order.workerFixtureActorId !== "enemy-worker"));
  }
});

test("H-20 can close stable-route branches after the storm while retaining disposal", () => {
  const binding = nativeScenarioBindings.cases["H-20"];
  const fixture = nativeScenarioFixture("H-20");
  const branchByVariant = fixture.assertions["H-20"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpointBranches, ["unrelated", "corridor"]);
  assert.deepEqual(binding.evidenceCheckpoints, [1600, 2000, 3000]);
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    const dispose = branchByVariant[variant.id] === "dispose";
    assert.equal(world.events.filter((event) => event.id.startsWith("loss-churn-wall-")).length, 6);
    assert.equal(world.routeOutages.some((outage) => outage.id === "churn-disposal-query"), dispose);
    if (!dispose) {
      assert.ok(world.events.every((event) => event.tick < binding.evidenceCheckpoints[0]));
      assert.ok(world.routeOutages.every((outage) => outage.throughTick < binding.evidenceCheckpoints[0]));
    }
  }
});

test("H-30 holds the faction's late native queue command and samples after release", () => {
  const fixture = nativeScenarioFixture("H-30"),
    contract = fixture.assertions["H-30"].requiredNativeScenario;
  assert.equal(contract.latestTick, 4000);
  assert.ok(fixture.recipe.checkpointTicks.includes(4000));
  for (const variant of fixture.recipe.variants) {
    assert.equal(
      variant.presetWorld.receiptFault.commandKind,
      variant.aiFaction === "Skaduwee" ? "production" : "research"
    );
    assert.equal(variant.presetWorld.receiptFault.throughTick, variant.aiFaction === "Skaduwee" ? 1800 : 2800);
    assert.equal(variant.presetWorld.brainFault.throughTick, 800);
  }
});

test("all supported native bindings are connected and no executable registration hides behind a draft", () => {
  const drafts = JSON.parse(
    readFileSync(
      new URL("../../../testing/fixtures/authoring/unexecuted-native-scenario-recipes.json", import.meta.url),
      "utf8"
    )
  );
  assert.deepEqual(drafts.scenarioIds, []);
  assert.deepEqual(drafts.cases, []);
  const manifest = JSON.parse(
    readFileSync(new URL("../../../testing/fixtures/skirmish-scenario-manifest.json", import.meta.url), "utf8")
  );
  assert.deepEqual(
    manifest.rows.filter((row) => row.drivers.includes("runtime") && !row.fixture && !row.runtimeSupport),
    []
  );
});

test("H-09 retains real compaction, SP codec restore and independent peer acknowledgment branches", () => {
  const fixture = nativeScenarioFixture("H-09");
  assert.equal(fixture.recipe.requiresMultiplayer, true);
  assert.equal(fixture.recipe.variants.length, 6);
  assert.ok(fixture.recipe.checkpointTicks.includes(20));
  assert.ok(fixture.recipe.checkpointTicks.includes(199));
  assert.equal(fixture.assertions["H-09"].requiredNativeScenario.latestTick, 2400);
  for (const variant of fixture.recipe.variants) {
    assert.equal(variant.captureConstruction, true);
    assert.equal(variant.captureCombat, true);
    assert.equal(variant.presetWorld.receiptFault.holdHistory, true);
  }
});

test("H-08 retains original timeout/cancel boundaries and both real old-epoch delivery orders", () => {
  const fixture = nativeScenarioFixture("H-08");
  assert.equal(fixture.recipe.requiresMultiplayer, true);
  assert.equal(fixture.recipe.variants.length, 8);
  assert.ok(fixture.recipe.checkpointTicks.includes(199));
  assert.ok(fixture.recipe.checkpointTicks.includes(1801));
  for (const variant of fixture.recipe.variants) {
    assert.equal(variant.presetWorld.receiptFault.holdHistory, true);
    assert.equal(variant.presetWorld.receiptFault.throughTick, 1800);
    assert.equal(variant.presetWorld.receiptFault.maximumCommands, 1);
  }
});

test("native cases cannot downgrade to generic counts or omit a faction, branch or physical channel", () => {
  for (const id of Object.keys(nativeScenarioBindings.cases))
    for (const mutate of [
      (value) => delete value.assertions[id].requiredNativeScenario,
      (value) => value.recipe.variants.pop(),
      (value) =>
        (value.recipe.variants[0].captureCombat = value.recipe.variants[0].captureCombat === true ? undefined : true),
      (value) =>
        (value.recipe.variants[0].captureConstruction =
          value.recipe.variants[0].captureConstruction === true ? undefined : true),
      (value) => (value.recipe.variants[0].evidenceStop = { earliestTick: 20, stableForTicks: 0 }),
      (value) => value.recipe.variants[0].seed++,
      (value) => {
        const variant = value.recipe.variants[0];
        const bank = variant.presetWorld?.resourceStarts[0];
        if (bank) bank.amounts.wood++;
        else variant.mapLabel = "invented-native-map";
      },
      (value) => (value.assertions[id].requiredNativeScenario.branchByVariant.invented = "quiet")
    ]) {
      const fixture = nativeScenarioFixture(id);
      mutate(fixture);
      assert.equal(validNativeScenarioFixture(fixture, id), false, id);
    }
});

test("source-controlled worlds reject erased perturbations, fake observations and altered topology", () => {
  for (const [id, branch, mutate] of [
    ["SCOUT-02", "hidden_health", (world) => (world.events = [])],
    ["SCOUT-02", "hidden_queue", (world) => (world.controls = [])],
    ["WALL-01", "terrain", (world) => (world.terrainPatches = [])],
    ["FIGHT-05", "stun", (world) => (world.completedResearch = [])],
    ["FIGHT-04", "healing", (world) => (world.completedResearch = [])],
    ["STRAT-10", "combined_loss", (world) => (world.events = [])],
    ["STRAT-07", "breach", (world) => (world.events = [])],
    ["H-28", "prefix", (world) => (world.sourceStocks = [])]
  ] as const) {
    const fixture = nativeScenarioFixture(id),
      binding = fixture.assertions[id].requiredNativeScenario;
    const variant = fixture.recipe.variants.find((variant) => binding.branchByVariant[variant.id] === branch);
    assert.ok(variant);
    mutate(variant.presetWorld);
    assert.equal(validNativeScenarioFixture(fixture, id), false, `${id}:${branch}`);
  }
});

test("capability-specific spell branches never invent the other faction's caster", () => {
  const fight = nativeScenarioFixture("FIGHT-05"),
    binding = fight.assertions["FIGHT-05"].requiredNativeScenario;
  for (const variant of fight.recipe.variants) {
    const branch = binding.branchByVariant[variant.id];
    if (branch === "stun") assert.equal(variant.humanFaction, "Skaduwee");
    if (branch === "slow") assert.equal(variant.humanFaction, "Tivara");
  }
});

test("unsupported naval and diplomacy content is explicit rather than silently invented", () => {
  const waterOnly = nativeScenarioFixture("DOMAIN-01");
  assert.deepEqual(
    waterOnly.recipe.variants.map(
      (variant) => waterOnly.assertions["DOMAIN-01"].requiredNativeScenario.branchByVariant[variant.id]
    ),
    ["irrelevant", "irrelevant"]
  );
  assert.equal(waterOnly.assertions["DOMAIN-01"].maximumTick, 400);
  assert.deepEqual(waterOnly.recipe.checkpointTicks, [20, 100, 199, 200, 399, 400]);
  for (const variant of waterOnly.recipe.variants) {
    assert.deepEqual(variant.presetWorld.actors.map((actor) => actor.fixtureActorId).sort(), [
      "army-0",
      "contact-group",
      "enemy-producer",
      "own-deposit",
      "own-source",
      "ready-granary",
      "ready-house",
      "ready-producer",
      "worker-0",
      "worker-1"
    ]);
    assert.ok(variant.presetWorld.terrainPatches.some((patch) => patch.terrain === "water"));
    assert.deepEqual(variant.presetWorld.initialOrders, []);
  }
  const naval = nativeScenarioFixture("DOMAIN-02");
  assert.ok(
    naval.recipe.variants.some(
      (variant) => naval.assertions["DOMAIN-02"].requiredNativeScenario.branchByVariant[variant.id] === "coast"
    )
  );
  assert.ok(naval.capabilityLimits.length);
  assert.deepEqual(
    naval.recipe.variants
      .filter((v) => v.aiFaction === "Skaduwee")
      .map((v) => naval.assertions["DOMAIN-02"].requiredNativeScenario.branchByVariant[v.id]),
    ["unsupported"]
  );
  assert.ok(nativeScenarioFixture("C-06").capabilityLimits.some((limit) => limit.includes("unsupported")));
});

test("recovery bindings preserve actual obstruction, healthy work and finite pending/error inputs", () => {
  for (const [id, branch, mutate] of [
    ["H-01", "persistent", (world) => (world.events = [])],
    ["H-02", "circling_worker", (world) => (world.controls = [])],
    ["H-03", "training", (world) => (world.queues = [])],
    ["H-03", "crop", (world) => (world.initialOrders = [])],
    [
      "H-04",
      "income_parent",
      (world) => (world.actors = world.actors.filter((a) => a.fixtureActorId !== "blocked-source"))
    ],
    ["H-19", "pending", (world) => (world.routeOutages[0].mode = "null")],
    ["H-19", "error", (world) => (world.routeOutages[0].mode = "pending")],
    [
      "H-24",
      "unsafe",
      (world) => (world.actors = world.actors.filter((a) => !a.fixtureActorId.startsWith("known-danger-")))
    ],
    ["H-25", "alternative", (world) => (world.controls = [])],
    ["H-26", "threat_clears", (world) => (world.events = [])]
  ] as const) {
    const fixture = nativeScenarioFixture(id),
      contract = fixture.assertions[id].requiredNativeScenario;
    const variant = fixture.recipe.variants.find((value) => contract.branchByVariant[value.id] === branch);
    assert.ok(variant);
    mutate(variant.presetWorld);
    assert.equal(validNativeScenarioFixture(fixture, id), false, `${id}:${branch}`);
  }
});

test("H-19 isolates optional route failure from nearby defense and bounds query recovery", () => {
  const fixture = nativeScenarioFixture("H-19"),
    contract = fixture.assertions["H-19"].requiredNativeScenario;
  assert.equal(contract.latestTick, 1040);
  assert.deepEqual(nativeScenarioBindings.cases["H-19"].evidenceCheckpoints, [1020]);
  assert.deepEqual(fixture.recipe.checkpointTicks, [20, 200, 400, 600, 800, 1000, 1020, 1040]);
  for (const variant of fixture.recipe.variants) {
    const world = variant.presetWorld;
    const branch = variant.id.slice(variant.id.lastIndexOf("-") + 1);
    assert.deepEqual(
      world.actors.map((actor) => actor.fixtureActorId).sort(),
      ["army-0", "army-1", "local-attacker", "mission-target", "own-deposit", "own-source", "worker-0"].sort()
    );
    assert.equal(world.routeOutages?.[0]?.fixtureActorIds.includes("army-0"), true);
    assert.equal(
      world.routeOutages?.[0]?.throughTick,
      branch === "pending" ? 1001 : 600,
      `${variant.id}: recovery window`
    );
    assert.equal(world.routeOutages?.[0]?.mode, branch === "error" ? "error" : "pending", `${variant.id}: fault mode`);
    assert.equal(world.controls.find((entry) => entry.id === "local-real-attack")?.applicationTick, 200);
    assert.deepEqual(world.resourceStarts.find((entry) => entry.playerNumber === 2)?.amounts, {
      food: 300,
      wood: 0,
      stone: 0,
      minerals: 0
    });
  }
});

test("H-21 native larger-unit clearance is explicitly deferred by the user", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../../../testing/fixtures/skirmish-scenario-manifest.json", import.meta.url), "utf8")
  );
  const row = manifest.rows.find((row) => row.id === "H-21");
  assert.equal(Object.hasOwn(nativeScenarioBindings.cases, "H-21"), false);
  assert.equal(row.runtimeRecipeDraft, undefined);
  assert.equal(row.runtimeSupport.status, "deferred_content");
  assert.equal(row.runtimeSupport.issue, 759);
  assert.match(row.runtimeSupport.reason, /User 2026-10-21/);
});
