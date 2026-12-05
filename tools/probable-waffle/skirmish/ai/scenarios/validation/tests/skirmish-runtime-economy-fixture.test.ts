import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validEconomyContracts, validResourceRecoveryContract } from "../skirmish-runtime-economy-fixture.ts";

const economy = JSON.parse(
  readFileSync(
    new URL("../../../testing/fixtures/native/economy/economy-delivery-native-gameplay.json", import.meta.url),
    "utf8"
  )
);
const recovery = JSON.parse(
  readFileSync(
    new URL("../../../testing/fixtures/native/economy/resource-recovery-native-gameplay.json", import.meta.url),
    "utf8"
  )
);

test("economy and source recovery recipes expose every required native branch", () => {
  for (const id of ["ECO-05", "H-16"])
    assert.equal(validEconomyContracts(economy.recipe, economy.assertions[id], id), true);
  assert.equal(validResourceRecoveryContract(recovery.recipe, recovery.assertions["ECO-06"]), true);
});

test("ECO-05 and H-16 worlds match the focused map contract", () => {
  for (const variant of economy.recipe.variants) {
    assert.equal(variant.timing, undefined);
  }
  const transfer = economy.recipe.variants.find((variant) => variant.id === "economy-surplus-labor");
  const transferWorkers = transfer.presetWorld.actors.filter((actor) => actor.actorName === "TivaraWorkerMale");
  assert.equal(transferWorkers.length, 3);
  assert.equal(
    transfer.presetWorld.initialOrders.filter((order) => order.sourceFixtureActorId === "food-source-0").length,
    2
  );
  assert.ok(
    transfer.presetWorld.initialOrders.some(
      (order) => order.workerFixtureActorId === "farmer" && order.sourceFixtureActorId === "field"
    )
  );
  assert.equal(transfer.presetWorld.queues[0].count, 5);
  assert.equal(transfer.presetWorld.initialOrders.length, 3);

  const poorDelivery = economy.recipe.variants.find((variant) => variant.id === "economy-poor-delivery");
  assert.equal(poorDelivery.presetWorld.actors.filter((actor) => actor.actorName === "TivaraWorkerMale").length, 5);
  assert.equal(poorDelivery.presetWorld.initialOrders.length, 4);
  assert.equal(
    poorDelivery.presetWorld.initialOrders.some((order) => order.workerFixtureActorId === "worker-5"),
    false
  );
});

test("empty or mistyped branches, unsupported pacing and missing receipt floor fail closed", () => {
  for (const mutate of [
    (f) => {
      f.assertions["ECO-05"].requiredEconomyContracts = {};
    },
    (f) => {
      f.assertions["ECO-05"].requiredEconomyContracts["economy-shared-budget"].branch = "budget_typo";
    },
    (f) => {
      f.recipe.fixedStepFrames = false;
    },
    (f) => {
      f.assertions["ECO-05"].requiredEconomyContracts["economy-surplus-labor"].minimumDelivered = 0;
    }
  ]) {
    const copy = structuredClone(economy);
    mutate(copy);
    assert.equal(validEconomyContracts(copy.recipe, copy.assertions["ECO-05"], "ECO-05"), false);
  }
});
test("recovery cannot silently change the physical source, stock, loss or deadline", () => {
  const recoveryVariant = recovery.recipe.variants[0];
  assert.equal(recoveryVariant.presetWorld.events[0].tick, 160);
  assert.equal(recoveryVariant.deadlines.lossBoundaryTick, 160);
  assert.equal(recoveryVariant.deadlines.rescueTick, 200);
  assert.equal(recoveryVariant.deadlines.readyTick, 924);
  assert.equal(recovery.assertions["ECO-06"].requiredResourceRecovery.latestTick, 924);
  for (const mutate of [
    (f) => {
      f.recipe.variants[0].presetWorld.sourceStocks[0].amount = 4;
    },
    (f) => {
      f.assertions["ECO-06"].requiredResourceRecovery.sourceFixtureActorId = "missing";
    },
    (f) => {
      f.recipe.variants[0].presetWorld.events[0].tick = 1200;
    },
    (f) => {
      delete f.recipe.variants[0].presetWorld.events[0].cargoTrigger;
    },
    (f) => {
      f.recipe.variants[0].presetWorld.events[0].cargoTrigger.workerFixtureActorId = "other";
    },
    (f) => {
      f.recipe.variants[0].presetWorld.events[0].cargoTrigger.sourceFixtureActorId = "other";
    },
    (f) => {
      f.recipe.variants[0].presetWorld.events[0].cargoTrigger.amount = 3;
    },
    (f) => {
      f.assertions["ECO-06"].requiredResourceRecovery.latestTick = 1400;
    }
  ]) {
    const copy = structuredClone(recovery);
    mutate(copy);
    assert.equal(validResourceRecoveryContract(copy.recipe, copy.assertions["ECO-06"]), false);
  }
});
