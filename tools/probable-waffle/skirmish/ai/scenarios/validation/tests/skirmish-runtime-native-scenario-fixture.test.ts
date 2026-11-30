import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { nativeScenarioBindings, nativeScenarioFixture } from "../../registration/native-scenario-registration.ts";
import { readNativeScenarioFixture } from "../../registration/read-native-scenario-fixture.ts";
import { validNativeScenarioFixture } from "../skirmish-runtime-native-scenario-fixture.ts";
import { producer, tile } from "../../worlds/native-scenario-worlds.ts";

test("classic proof checkpoints follow the authored window closure and mission removal", () => {
  for (const id of ["C-02", "C-03"]) {
    const binding = nativeScenarioBindings.cases[id];
    const fixture = nativeScenarioFixture(id);
    assert.deepEqual(binding.evidenceCheckpoints, [1600, 2000, 2400, 3000]);
    if (id === "C-03")
      assert.deepEqual(binding.evidenceCheckpointBranches, ["deficit", "fulfilled", "paid_queue", "need_removed"]);
    for (const variant of fixture.recipe.variants) {
      assert.ok(variant.presetWorld.controls.every((control) => control.applicationTick < 1600));
      assert.ok(variant.presetWorld.events.every((event) => event.tick < 1600));
    }
  }
});

test("all native bindings retain their full branches and original acceptance obligations", () => {
  const ids = Object.keys(nativeScenarioBindings.cases);
  assert.equal(ids.length, 85);
  const manifest = JSON.parse(
    readFileSync(new URL("../../../testing/fixtures/skirmish-scenario-manifest.json", import.meta.url), "utf8")
  );
  for (const id of ids) {
    const row = manifest.rows.find((row) => row.id === id);
    assert.ok(row.fixture.startsWith("native/"));
    assert.ok(row.fixture.includes(`/${id.toLowerCase()}-`));
    assert.equal(row.runtimeRecipeDraft, undefined);
    const fixture = readNativeScenarioFixture(
      fileURLToPath(new URL("../../../testing/fixtures/", import.meta.url)),
      row.fixture
    );
    assert.equal(validNativeScenarioFixture(fixture, id), true);
    assert.ok(fixture.acceptance.required.length > 0);
    assert.ok(fixture.acceptance.forbidden.length > 0);
    assert.equal(fixture.status, "authored_not_executed");
  }
});

test("C-01 funds all four pre-tick infantry queue commands before the post-queue resource reset", () => {
  const fixture = nativeScenarioFixture("C-01"),
    binding = nativeScenarioBindings.cases["C-01"];
  assert.equal(binding.latestTick, 1600);
  assert.deepEqual(binding.evidenceCheckpoints, [400, 800, 1200]);
  assert.deepEqual(fixture.recipe.checkpointTicks, [20, 200, 400, 800, 1200, 1600]);
  for (const variant of fixture.recipe.variants) {
    assert.equal(variant.presetWorld.queues?.[0]?.count, 4, variant.id);
    assert.equal(
      variant.presetWorld.resourceGrants.find((grant) => grant.playerNumber === 2)?.amounts.food,
      80,
      variant.id
    );
    assert.equal(
      variant.presetWorld.resourceStarts?.find((start) => start.playerNumber === 2)?.amounts.food,
      1200,
      variant.id
    );
    assert.ok(variant.presetWorld.controls.every((control) => control.requestTick <= 200), variant.id);
  }
});

test("DOMAIN-02 checks the coastal paid-ship outcome without shortening its other controls", () => {
  const binding = nativeScenarioBindings.cases["DOMAIN-02"];
  const fixture = nativeScenarioFixture("DOMAIN-02");
  const branches = fixture.assertions["DOMAIN-02"].requiredNativeScenario.branchByVariant;
  assert.deepEqual(binding.evidenceCheckpoints, [1600, 2000, 2400]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["coast"]);
  const coast = fixture.recipe.variants.filter((variant) => branches[variant.id] === "coast");
  assert.equal(coast.length, 1);
  assert.equal(coast[0].aiFaction, "Tivara");
  assert.equal(coast[0].additionalAiPlayers, undefined);
  assert.ok(coast[0].presetWorld.actors.some((actor) => actor.fixtureActorId === "contact-group"));
  assert.ok(fixture.recipe.variants.some((variant) => branches[variant.id] === "unsupported"));
  assert.ok(fixture.recipe.variants.some((variant) => branches[variant.id] === "unreachable"));
});

test("C-04 keeps only the real scouting decision roster and bounds its repeated-observation window", () => {
  const fixture = nativeScenarioFixture("C-04"),
    binding = nativeScenarioBindings.cases["C-04"];
  assert.equal(binding.latestTick, 1000);
  assert.deepEqual(binding.evidenceCheckpoints, [200, 400, 800]);
  assert.deepEqual(binding.evidenceCheckpointBranches, ["answered", "repeated", "distinct", "irrelevant"]);
  for (const variant of fixture.recipe.variants) {
    assert.ok(variant.presetWorld.actors.length <= 12);
    const actorRoles = new Set(variant.presetWorld.actors.map((actor) => actor.fixtureActorId));
    assert.ok(variant.presetWorld.initialOrders.every((order) => actorRoles.has(order.workerFixtureActorId)));
    assert.equal(
      variant.presetWorld.actors.find((actor) => actor.fixtureActorId === "scout-probe")?.actorName,
      variant.aiFaction === "Tivara" ? "TivaraAlchemist" : "SkaduweeOwl"
    );
    assert.equal(actorRoles.has("distinct-contact"), variant.id.includes("-distinct"));
    const contact = variant.presetWorld.actors.find((actor) => actor.fixtureActorId === "contact-group");
    assert.equal(
      contact?.actorName,
      variant.id.includes("-irrelevant")
        ? `${variant.aiFaction === "Tivara" ? "Skaduwee" : "Tivara"}WorkerMale`
        : producer(variant.aiFaction === "Tivara" ? "Skaduwee" : "Tivara")
    );
    assert.deepEqual(contact?.position, variant.id.includes("-repeated") ? tile(23, 28) : tile(12, 28));
  }
});

test("C-05 isolates bait pursuit, real defenders, danger and post-battle targets", () => {
  const fixture = nativeScenarioFixture("C-05"),
    binding = nativeScenarioBindings.cases["C-05"];
  assert.equal(binding.latestTick, 1100);
  for (const variant of fixture.recipe.variants) {
    const roles = new Set(variant.presetWorld.actors.map((actor) => actor.fixtureActorId));
    assert.ok(variant.presetWorld.actors.length <= 27, `${variant.id}: remove unrelated match actors`);
    assert.equal(Array.from({ length: 8 }, (_, index) => roles.has(`army-${index}`)).every(Boolean), true);
    assert.equal(roles.has("contact-group"), true);
    assert.equal(roles.has("own-deposit"), true);
    assert.equal(roles.has("front-target-a"), true);
    assert.equal(roles.has("front-target-b"), false);
    assert.equal(
      variant.presetWorld.actors.find((actor) => actor.fixtureActorId === "front-target-a")?.actorName,
      variant.aiFaction === "Tivara" ? "FrostForge" : "Sandhold"
    );
    assert.deepEqual(
      variant.presetWorld.actors.find((actor) => actor.fixtureActorId === "front-target-a")?.position,
      tile(13, 12)
    );
    assert.equal(
      [...roles].filter((role) => role.startsWith("pursuit-danger-")).length,
      variant.id.includes("-unsafe") ? 6 : variant.id.includes("-bait") || variant.id.includes("-valuable") ? 1 : 0
    );
    for (
      let index = 0;
      index <
      (variant.id.includes("-unsafe") ? 6 : variant.id.includes("-bait") || variant.id.includes("-valuable") ? 1 : 0);
      index++
    )
      assert.deepEqual(
        variant.presetWorld.actors.find((actor) => actor.fixtureActorId === `pursuit-danger-${index}`)?.position,
        tile(20 - (index % 3) * 4, 18 + Math.floor(index / 3) * 4)
      );
    assert.ok(variant.presetWorld.controls.some((control) => control.id === "bait-attack"));
    assert.equal(
      variant.presetWorld.controls.some((control) => control.id === "bait-retreat"),
      variant.id.includes("-bait") || variant.id.includes("-valuable")
    );
  }
});
