import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { workspaceRoot } from "../../shared/workspace-paths.ts";
import { readNativeScenarioFixture } from "../../scenarios/registration/read-native-scenario-fixture.ts";
import { loadReviewedRuntimeBudgets, validateRuntimePreLaunchGuard } from "../skirmish-runtime-prelaunch-guard.ts";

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
