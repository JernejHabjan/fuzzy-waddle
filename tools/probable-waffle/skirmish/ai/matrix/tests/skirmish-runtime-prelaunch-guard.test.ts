import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { workspaceRoot } from "../../shared/workspace-paths.ts";
import { readNativeScenarioFixture } from "../../scenarios/registration/read-native-scenario-fixture.ts";
import {
  loadReviewedRuntimeBudgets,
  validateRuntimePreLaunchGuard,
  validateRuntimeRequestPreLaunch
} from "../skirmish-runtime-prelaunch-guard.ts";

const fixtureDirectory = join(workspaceRoot, "tools/probable-waffle/skirmish/ai/testing/fixtures");
const manifest = JSON.parse(readFileSync(join(fixtureDirectory, "skirmish-scenario-manifest.json"), "utf8"));
const reviewedBudgets = loadReviewedRuntimeBudgets(fixtureDirectory);

function loadScenario(scenarioId: string) {
  const row = manifest.rows.find((candidate) => candidate.id === scenarioId);
  assert.ok(row, `missing manifest row ${scenarioId}`);
  const fixture = row.fixture ? readNativeScenarioFixture(fixtureDirectory, row.fixture) : null;
  return { row, fixture };
}

test("accepts all runnable reviewed selections (PRO-07, TECH-01, TECH-03, TECH-04, TECH-06, H-06, H-07)", () => {
  for (const id of ["PRO-07", "TECH-01", "TECH-03", "TECH-04", "TECH-06", "H-06", "H-07"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.doesNotThrow(() =>
      validateRuntimePreLaunchGuard({
        rows: [row],
        fixtures: [fixture],
        reviewedBudgets
      })
    );
  }
});

test("rejects PRO-07 contention request for 2,500 ticks against its 93-tick proof ceiling", () => {
  const { row, fixture } = loadScenario("PRO-07");
  const oversizedAssertion = structuredClone(fixture);
  oversizedAssertion.assertions["PRO-07"].maximumTick = 2500;
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [oversizedAssertion], reviewedBudgets }),
    /prelaunch_tick_budget_exceeded:PRO-07:tivara-shared-contention:2500>93\+0/
  );

  const oversizedCheckpoints = structuredClone(fixture);
  const contention = oversizedCheckpoints.recipe.variants.find((v) => v.id === "tivara-shared-contention");
  contention.checkpointTicks = [2, 6, 73, 2500];
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [oversizedCheckpoints], reviewedBudgets }),
    /prelaunch_tick_budget_exceeded:PRO-07:tivara-shared-contention:2500>93\+0/
  );
});

test("rejects PRO-07 contention when research speed override is omitted or foreign Granary is present", () => {
  const { row, fixture } = loadScenario("PRO-07");

  const missingResearchOverride = structuredClone(fixture);
  const v1 = missingResearchOverride.recipe.variants.find((v) => v.id === "tivara-shared-contention");
  delete v1.timing.researchTimeMs;
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [missingResearchOverride], reviewedBudgets }),
    /prelaunch_missing_timing_override:PRO-07:tivara-shared-contention:researchTimeMs/
  );

  const illegalGranary = structuredClone(fixture);
  const v2 = illegalGranary.recipe.variants.find((v) => v.id === "tivara-shared-contention");
  v2.presetWorld.actors.push({
    fixtureActorId: "granary",
    actorName: "Granary",
    owner: 2,
    position: { x: 0, y: 1200, z: 0 }
  });
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [illegalGranary], reviewedBudgets }),
    /prelaunch_illegal_faction_actor:PRO-07:tivara-shared-contention:granary:Granary:Tivara/
  );
});

test("enforces separate final capture tick allowance (at most 1) and rejects unreviewed variants or missing bounds", () => {
  const { row, fixture } = loadScenario("TECH-01");

  const withCaptureAllowance = {
    ...reviewedBudgets,
    scenarios: {
      ...reviewedBudgets.scenarios,
      "TECH-01": {
        ...reviewedBudgets.scenarios["TECH-01"],
        variants: {
          ...reviewedBudgets.scenarios["TECH-01"].variants,
          "technology-mass-army": {
            ...reviewedBudgets.scenarios["TECH-01"].variants["technology-mass-army"],
            captureTickAllowance: 1 as const
          }
        }
      }
    }
  };
  const at26 = structuredClone(fixture);
  at26.assertions["TECH-01"].maximumTick = 26;
  at26.recipe.variants[0].checkpointTicks = [2, 4, 24, 25, 26];
  assert.doesNotThrow(() =>
    validateRuntimePreLaunchGuard({ rows: [row], fixtures: [at26], reviewedBudgets: withCaptureAllowance })
  );

  const unreviewedVariant = structuredClone(fixture);
  unreviewedVariant.recipe.variants[0].id = "technology-unreviewed-variant";
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [unreviewedVariant], reviewedBudgets }),
    /prelaunch_unreviewed_variant:TECH-01:technology-unreviewed-variant/
  );

  const { "TECH-01": _omitted, ...remainingScenarios } = reviewedBudgets.scenarios;
  void _omitted;
  const missingBudget = { ...reviewedBudgets, scenarios: remainingScenarios };
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [fixture], reviewedBudgets: missingBudget }),
    /prelaunch_missing_reviewed_budget:TECH-01/
  );
});

test("unit-only selections (TECH-02, TECH-05) launch zero browser worlds and fail closed if routed to runtime", () => {
  for (const id of ["TECH-02", "TECH-05"]) {
    const { row } = loadScenario(id);
    assert.deepEqual(row.drivers, ["pure"]);
    assert.equal(row.fixture, null);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("unresolved peer/throughput variants (H-08, H-09, H-10) fail closed out of runnable fast selection", () => {
  for (const id of ["H-08", "H-09", "H-10"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unresolved_bound:${id}:`)
    );
  }
});

test("reviewed recovery and reservation legacy requests fail before launch, including mixed requests", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["H-01", "H-02", "H-03", "H-04", "H-05", "H-11", "H-12"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
    assert.throws(
      () => validateRuntimeRequestPreLaunch(fixtureDirectory, [id], [fixture]),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
    const oversizedLegacy = structuredClone(fixture);
    oversizedLegacy.recipe.variants[0].checkpointTicks = [25000];
    oversizedLegacy.assertions[id].maximumTick = 25000;
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [oversizedLegacy], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Access legacy worlds cannot launch until their own bounds are reviewed", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["DOMAIN-01", "DOMAIN-02", "DOMAIN-05", "DOMAIN-06", "H-19", "H-20"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
    const oversized = structuredClone(fixture);
    oversized.recipe.variants[0].checkpointTicks = [20000];
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [oversized], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
  assert.throws(
    () => validateRuntimeRequestPreLaunch(fixtureDirectory, ["PRO-07", "UNKNOWN"], [allowed.fixture]),
    /prelaunch_unknown_scenario:UNKNOWN/
  );
});

test("Scouting legacy worlds cannot launch alone or with a reviewed selection", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["SCOUT-01", "SCOUT-02", "SCOUT-03", "SCOUT-04", "SCOUT-05", "H-22"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
    assert.throws(
      () => validateRuntimeRequestPreLaunch(fixtureDirectory, [id], [fixture]),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Placement and expansion legacy worlds fail closed in a mixed selection", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["PLACE-01", "PLACE-02", "PLACE-03", "EXP-01", "EXP-02"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Fortification legacy worlds fail closed in a mixed selection", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["WALL-01", "WALL-02", "WALL-03", "WALL-04", "WALL-05", "H-27", "H-28"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("H-29 retains its island content gate", () => {
  const { row } = loadScenario("H-29");
  assert.equal(row.fixture, null);
  assert.equal(row.runtimeSupport.status, "deferred_content");
  assert.equal(reviewedBudgets.scenarios["H-29"].expectedBrowserWorlds, 0);
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [], reviewedBudgets }),
    /prelaunch_unit_only_browser_launch:H-29/
  );
});

test("Combat legacy worlds fail closed in a mixed selection", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["RAID-01", "RAID-02", "RAID-03", "FIGHT-01", "FIGHT-02", "FIGHT-03", "FIGHT-04",
    "FIGHT-05", "H-23", "H-24", "H-25", "H-26"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Strategy legacy worlds, including the 18,000 tick victory case, fail closed", () => {
  const allowed = loadScenario("PRO-07");
  for (let index = 1; index <= 13; index++) {
    const id = `STRAT-${String(index).padStart(2, "0")}`;
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Lifecycle legacy worlds fail closed in a mixed selection", () => {
  const allowed = loadScenario("PRO-07");
  for (const id of ["H-30", "H-31", "H-32"]) {
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Debug selections fail closed until reviewed; DBG-02 has no browser fixture", () => {
  const allowed = loadScenario("PRO-07");
  for (let index = 1; index <= 6; index++) {
    const id = `DBG-${String(index).padStart(2, "0")}`;
    const { row, fixture } = loadScenario(id);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({
        rows: [allowed.row, row], fixtures: fixture ? [allowed.fixture, fixture] : [allowed.fixture], reviewedBudgets
      }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
    if (id === "DBG-02") assert.equal(fixture, null);
  }
});

test("Classic RTS legacy worlds fail closed in a mixed selection", () => {
  const allowed = loadScenario("PRO-07");
  for (let index = 1; index <= 6; index++) {
    const id = `C-${String(index).padStart(2, "0")}`;
    const { row, fixture } = loadScenario(id);
    assert.ok(fixture);
    assert.throws(
      () => validateRuntimePreLaunchGuard({ rows: [allowed.row, row], fixtures: [allowed.fixture, fixture], reviewedBudgets }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
  }
});

test("Continuous legacy worlds and deferred island content cannot launch", () => {
  const allowed = loadScenario("PRO-07");
  for (let index = 1; index <= 8; index++) {
    const id = `SEQ-${String(index).padStart(2, "0")}`;
    const { row, fixture } = loadScenario(id);
    assert.equal(reviewedBudgets.scenarios[id].expectedBrowserWorlds, 0);
    assert.throws(
      () => validateRuntimePreLaunchGuard({
        rows: [allowed.row, row], fixtures: fixture ? [allowed.fixture, fixture] : [allowed.fixture], reviewedBudgets
      }),
      new RegExp(`prelaunch_unit_only_browser_launch:${id}`)
    );
    if (id === "SEQ-05") {
      assert.equal(fixture, null);
      assert.equal(row.runtimeSupport.status, "deferred_content");
    }
  }
});

test("direct requests accept a reviewed single ID and reject a changed expanded fixture", () => {
  const { fixture } = loadScenario("PRO-07");
  assert.doesNotThrow(() => validateRuntimeRequestPreLaunch(fixtureDirectory, ["PRO-07"], [fixture]));
  const oversized = structuredClone(fixture);
  oversized.recipe.variants[0].checkpointTicks = [2500];
  assert.throws(
    () => validateRuntimeRequestPreLaunch(fixtureDirectory, ["PRO-07"], [oversized]),
    /prelaunch_fixture_mismatch:PRO-07/
  );
  assert.throws(
    () => validateRuntimeRequestPreLaunch(fixtureDirectory, ["TECH-02"], []),
    /prelaunch_unit_only_browser_launch:TECH-02/
  );
});

test("rejects malformed checkpoint ticks and diagnostic repetitions instead of comparing NaN", () => {
  const { row, fixture } = loadScenario("PRO-07");
  const malformed = structuredClone(fixture);
  const selected = malformed.recipe.variants.find((variant) => variant.id === "tivara-shared-contention");
  assert.ok(selected);
  selected.checkpointTicks = [2, Number.NaN];
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [malformed], reviewedBudgets }),
    /prelaunch_invalid_checkpoint:PRO-07/
  );
  assert.throws(
    () => validateRuntimePreLaunchGuard({
      rows: [row], fixtures: [fixture], reviewedBudgets,
      diagnosticSelection: { scenarioId: "PRO-07", variantId: "tivara-shared-contention", repetition: 0.5 }
    }),
    /prelaunch_repetition_mismatch:PRO-07/
  );
});

test("reviewed standalone selection rejects an unauthorized faction and repeat", () => {
  const { row, fixture } = loadScenario("PRO-07");
  const altered = structuredClone(fixture);
  altered.recipe.variants[0].aiFaction = "Skaduwee";
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [altered], reviewedBudgets }),
    /prelaunch_faction_mismatch:PRO-07/
  );
  assert.throws(
    () => validateRuntimePreLaunchGuard({
      rows: [row], fixtures: [fixture], reviewedBudgets,
      diagnosticSelection: { scenarioId: "PRO-07", variantId: "tivara-shared-contention", repetition: 2 }
    }),
    /prelaunch_repetition_mismatch:PRO-07/
  );
});

test("rejects missing milestone bounds and milestones beyond the independently approved proof tick", () => {
  const { row, fixture } = loadScenario("PRO-07");
  const record = reviewedBudgets.scenarios["PRO-07"];
  const variant = record.variants["tivara-shared-contention"];
  const withMilestones = (milestones: Record<string, number>) => ({
    ...reviewedBudgets,
    scenarios: {
      ...reviewedBudgets.scenarios,
      "PRO-07": { ...record, variants: { ...record.variants, "tivara-shared-contention": { ...variant, milestones } } }
    }
  });
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [fixture], reviewedBudgets: withMilestones({}) }),
    /prelaunch_missing_milestones:PRO-07/
  );
  assert.throws(
    () => validateRuntimePreLaunchGuard({
      rows: [row], fixtures: [fixture], reviewedBudgets: withMilestones({ decision: 2, output: 94 })
    }),
    /prelaunch_invalid_milestone:PRO-07:tivara-shared-contention:output:94/
  );
});

test("H-05 requires independently bounded action checkpoints and an applied-attack trigger", () => {
  const { row } = loadScenario("H-05");
  const source = loadScenario("PRO-07").fixture;
  const fixture = structuredClone(source);
  fixture.scenarioIds = ["H-05"];
  fixture.assertions = { "H-05": { maximumTick: 6 } };
  const variant = fixture.recipe.variants[0];
  variant.id = "h05-guard-control";
  variant.scenarioIds = ["H-05"];
  variant.checkpointTicks = [2, 3, 4, 5, 6];
  variant.presetWorld.events = [];
  variant.captureConstruction = false;
  variant.captureCombat = false;
  const budget = {
    ...reviewedBudgets,
    scenarios: { ...reviewedBudgets.scenarios, "H-05": {
      drivers: ["pure", "runtime"], expectedBrowserWorlds: 1,
      variants: { [variant.id]: { status: "runnable", aiFaction: variant.aiFaction, humanFaction: variant.humanFaction,
        expectedRepetitions: 1, approvedProofTick: 5, captureTickAllowance: 1,
        milestones: { loss: 2, decision: 3, application: 4, impact: 5 } } }
    } }
  } as unknown as typeof reviewedBudgets;
  const run = () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [fixture], reviewedBudgets: budget });
  assert.throws(run, /prelaunch_h05_action_deadline_mismatch/);
  variant.deadlines = { lossBoundaryTick: 2, postLossTick: 3, applicationTick: 4, readyTick: 5, captureTick: 6 };
  variant.checkpointTicks = [2, 3, 5, 6];
  assert.throws(run, /prelaunch_h05_action_checkpoint_missing/);
  variant.checkpointTicks = [2, 3, 4, 5, 6];
  assert.throws(run, /prelaunch_h05_production_capture_missing/);
  variant.captureConstruction = true;
  assert.throws(run, /prelaunch_h05_combat_capture_missing/);
  variant.captureCombat = true;
  assert.throws(run, /prelaunch_h05_applied_attack_trigger_missing/);
  variant.presetWorld.events = [{
    id: "loss-optional-purpose", tick: 2, kind: "destroy_owned_actor", owner: 1,
    objectName: "WorkMill", fixtureActorId: "authority-target",
    attackTrigger: { attackerFixtureActorId: "original-fighter" }
  }];
  assert.throws(run, /prelaunch_action_enforcement_incomplete:H-05:h05-guard-control/);
});

test("H-01, H-11 and H-12 stay closed if numeric budgets precede complete checkpoint enforcement", () => {
  const { fixture: source } = loadScenario("PRO-07");
  const sourceBudget = reviewedBudgets.scenarios["PRO-07"].variants["tivara-shared-contention"];
  for (const id of ["H-01", "H-11", "H-12"]) {
    const { row } = loadScenario(id);
    const fixture = structuredClone(source);
    fixture.scenarioIds = [id];
    fixture.assertions = { [id]: { maximumTick: 93 } };
    const variant = fixture.recipe.variants[0];
    variant.id = `guard-${id}`;
    variant.scenarioIds = [id];
    if (id === "H-12") {
      variant.deadlines = { stagedPaidNeighborTick: 2, decisionTick: 3 };
      variant.checkpointTicks = [2, 93];
      variant.presetWorld.stagedPaidNeighbor = { fixtureActorId: "paid-neighbor-site", deadlineTick: 3 };
    }
    const budgets = {
      ...reviewedBudgets,
      scenarios: { ...reviewedBudgets.scenarios, [id]: {
        drivers: ["pure", "runtime"], expectedBrowserWorlds: 1, variants: { [variant.id]: id === "H-12"
          ? { ...sourceBudget, milestones: { ...sourceBudget.milestones, stagedPaidNeighbor: 2, decision: 3 } } : sourceBudget }
      } }
    } as unknown as typeof reviewedBudgets;
    const run = () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [fixture], reviewedBudgets: budgets });
    if (id === "H-12") {
      assert.throws(run, /prelaunch_h12_paid_neighbor_deadline_mismatch/);
      variant.presetWorld.stagedPaidNeighbor.deadlineTick = 2;
      const wrongBudget = structuredClone(budgets);
      wrongBudget.scenarios[id].variants[variant.id].milestones.stagedPaidNeighbor = 3;
      assert.throws(() => validateRuntimePreLaunchGuard({
        rows: [row], fixtures: [fixture], reviewedBudgets: wrongBudget
      }), /prelaunch_h12_paid_neighbor_deadline_mismatch/);
      variant.deadlines.decisionTick = 2;
      const simultaneousBudget = structuredClone(budgets);
      simultaneousBudget.scenarios[id].variants[variant.id].milestones.decision = 2;
      assert.throws(() => validateRuntimePreLaunchGuard({
        rows: [row], fixtures: [fixture], reviewedBudgets: simultaneousBudget
      }), /prelaunch_h12_paid_neighbor_deadline_mismatch/);
      variant.deadlines.decisionTick = 3;
    }
    assert.throws(run,
      new RegExp(`prelaunch_action_enforcement_incomplete:${id}:guard-${id}`));
  }
});

test("rejects duplicate expanded variants and duplicate or mismatched scenario selections", () => {
  const { row, fixture } = loadScenario("PRO-07");
  const duplicate = structuredClone(fixture);
  const selected = duplicate.recipe.variants.find((variant) => variant.id === "tivara-shared-contention");
  assert.ok(selected);
  duplicate.recipe.variants.push(structuredClone(selected));
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row], fixtures: [duplicate], reviewedBudgets }),
    /prelaunch_duplicate_variant:PRO-07/
  );
  assert.throws(
    () => validateRuntimePreLaunchGuard({ rows: [row, row], fixtures: [fixture], reviewedBudgets }),
    /prelaunch_duplicate_scenario/
  );
  assert.throws(
    () => validateRuntimePreLaunchGuard({
      rows: [row], fixtures: [fixture], reviewedBudgets,
      diagnosticSelection: { scenarioId: "H-01", variantId: "anything", repetition: 1 }
    }),
    /prelaunch_diagnostic_selection_mismatch/
  );
});
