import { createHash } from "node:crypto";
import { join } from "node:path";
import { runPureJestWithScenarioEvidence } from "./pure-scenario-evidence.ts";
import { economyPureSelection } from "./economy-pure-selection.ts";
import { productionPureSelection } from "./production-pure-selection.ts";
import { technologyPureSelection } from "./technology-pure-selection.ts";
import { authorityPureSelection } from "./authority-pure-selection.ts";
import { recoveryReservationsPureSelection } from "./recovery-reservations-pure-selection.ts";
import { accessPureSelection } from "./access-pure-selection.ts";
import { scoutingPureSelection } from "./scouting-pure-selection.ts";
import { placementPureSelection } from "./placement-pure-selection.ts";
import { fortificationPureSelection } from "./fortification-pure-selection.ts";
import { transportPureSelection } from "./transport-pure-selection.ts";
import { combatPureSelection } from "./combat-pure-selection.ts";
import { strategyPureSelection } from "./strategy-pure-selection.ts";
import { lifecyclePureSelection } from "./lifecycle-pure-selection.ts";
import { debugPureSelection } from "./debug-pure-selection.ts";
import { classicPureSelection } from "./classic-pure-selection.ts";
import { mixedFocusedPureSelection } from "./mixed-focused-pure-selection.ts";
import { pnpmInvocation } from "../shared/command-invocation.ts";
import { readPureFixtureCase } from "../scenarios/validation/pure-fixture-cases.ts";
import { pureFixtureReference, runtimeFixtureReference } from "../scenarios/validation/skirmish-matrix-fixtures.ts";
import { digestString, readHead, readJson, readWorkingTreeSource } from "./skirmish-matrix-io.ts";
import { createRuntimeResultPath, readRuntimeResultOutcome } from "./skirmish-runtime-result.ts";
import { writeRuntimeRequest } from "../shared/transport/skirmish-ai-runtime-request-transport.ts";
import { readNativeScenarioFixture } from "../scenarios/registration/read-native-scenario-fixture.ts";
import { assembleRuntimeParts } from "../shared/transport/skirmish-ai-runtime-parts.ts";
import {
  mergeRuntimeShardReports,
  planRuntimeExecutionShards,
  spawnStreamingRuntime
} from "./skirmish-runtime-shards.ts";
import { loadReviewedRuntimeBudgets, validateRuntimePreLaunchGuard } from "./skirmish-runtime-prelaunch-guard.ts";

/** Pure-only rows do not create browser work, including within a mixed selection. */
export function selectedRuntimeRows(rows, mode) {
  return mode === "pure" ? [] : rows.filter((row) => row.drivers.includes("runtime") && runtimeFixtureReference(row));
}

export async function invokeSelectedHarness(input, context) {
  const { manifest, fixtureDirectory } = context;
  const requestedPure = input.mode !== "runtime";
  const pureRows = requestedPure
    ? input.rows.filter((row) => row.drivers.includes("pure") && pureFixtureReference(row, fixtureDirectory))
    : [];
  const runtimeRows = selectedRuntimeRows(input.rows, input.mode);
  // Validate the entire selection before any shard can start a browser host.
  if (runtimeRows.length) {
    const fixtures = runtimeRows.map((row) => readNativeScenarioFixture(fixtureDirectory, runtimeFixtureReference(row)));
    validateRuntimePreLaunchGuard({
      rows: runtimeRows,
      fixtures,
      reviewedBudgets: loadReviewedRuntimeBudgets(fixtureDirectory),
      diagnosticSelection: input.diagnosticSelection ?? null
    });
  }
  const pure = pureRows.length > 0 ? invokeHarness({ ...input, rows: pureRows, mode: "pure" }, context) : null;
  const runtime =
    runtimeRows.length > 0
      ? await invokeRuntimeHarness({ ...input, rows: runtimeRows, mode: "runtime" }, context)
      : null;
  if (!pure) return runtime;
  if (!runtime) return pure;
  return {
    schemaVersion: 1,
    status: pure.status === "passed" && runtime.status === "passed" ? "passed" : "failed",
    suite: input.suite,
    manifestVersion: manifest.manifestVersion,
    candidate: input.candidate ?? readHead(),
    baseline: input.baseline ?? null,
    rows: input.rows.map((row) => row.id),
    workCounts: {
      scenarios: input.rows.length,
      testSuites: pure.workCounts.testSuites + runtime.workCounts.testSuites,
      tests: pure.workCounts.tests + runtime.workCounts.tests,
      decisions: pure.workCounts.decisions + runtime.workCounts.decisions,
      ticks: pure.workCounts.ticks + runtime.workCounts.ticks
    },
    pure,
    runtime
  };
}

export function invokeHarness(input, context) {
  const { manifest, workspaceRoot, fixtureDirectory } = context;
  const environment = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, "--max-old-space-size=8192"].filter(Boolean).join(" "),
    AI_SKIRMISH_MATRIX_REQUEST: JSON.stringify({
      schemaVersion: 1,
      manifestVersion: manifest.manifestVersion,
      suite: input.suite,
      stage: input.stage ?? null,
      candidate: input.candidate ?? null,
      baseline: input.baseline ?? null,
      seed: input.seed ?? null,
      mode: input.mode ?? "both",
      scenarioIds: input.rows.map((row) => row.id),
      replayArtifactPath: input.options?.artifactPath ?? null,
      untilTick: input.options?.untilTick ?? null,
      breakOn: input.options?.breakOn ?? null
    })
  };
  const workingTreeSource = input.suite === "stage-smoke" ? readWorkingTreeSource() : "";
  const workingTreeDigest = workingTreeSource.length > 0 ? digestString(workingTreeSource) : null;
  const fixtureDigest = digestString(
    JSON.stringify(
      input.rows.map((row) => {
        const reference = pureFixtureReference(row, fixtureDirectory);
        return { row, fixture: reference ? readJson(join(fixtureDirectory, reference), 1024 * 1024) : null };
      })
    )
  );
  const includesAuthoredTactics = input.rows.some(
    (row) => row.authoredFixture === "pure/combat/tactical-domain-support-and-transport-controls.json"
  );
  const includesAuthoredAdaptation = input.rows.some(
    (row) => row.authoredFixture === "pure/adaptation/research-counter-composition-and-visibility-controls.json"
  );
  const includesAuthoredProduction = input.rows.some(
    (row) => row.authoredFixture === "pure/production/production-scenarios.json"
  );
  const includesAuthoredEconomySupply = input.rows.some(
    (row) => row.authoredFixture === "pure/economy/economy-supply-scenarios.json"
  );
  const includesAuthoredEconomyForecast = input.rows.some(
    (row) => row.authoredFixture === "pure/economy/economy-forecast-scenarios.json"
  );
  const includesAuthoredOpeningBootstrap = input.rows.some(
    (row) => row.authoredFixture === "pure/economy/opening-bootstrap-scenarios.json"
  );
  const includesAuthoredResourceService = input.rows.some(
    (row) => row.authoredFixture === "pure/economy/resource-service-scenarios.json"
  );
  const includesAuthoredPressureStrategy = input.rows.some(
    (row) => row.authoredFixture === "pure/strategy/pressure-strategy-scenarios.json"
  );
  const includesAuthoredVictoryRoute = input.rows.some(
    (row) => row.authoredFixture === "pure/strategy/victory-route-scenarios.json"
  );
  const baseTestNames = [
    "ai-(scenario-harness|runtime-scenario|repro-cli)",
    "authoritative-state-projection",
    "actor-manager-ai-save"
  ];
  const cases = input.rows.flatMap((row) => {
    const reference = pureFixtureReference(row, fixtureDirectory);
    const selected = reference
      ? readPureFixtureCase(readJson(join(fixtureDirectory, reference), 1024 * 1024), row.id)
      : null;
    return selected ? [selected] : [];
  });
  for (const file of new Set<string>(cases.flatMap((entry) => entry.tests.map((test) => test.file)))) {
    baseTestNames.push(file.slice(0, -8).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  }
  if (input.rows.some((row) => row.authoredFixture === "pure/fortification/placement-recovery-scenarios.json")) {
    baseTestNames.push(
      "ai-(placement-access-scenarios|expansion-access-scenarios|fortification-(manager|recovery|continuation))"
    );
  }
  const authoredTestNames = [
    "ai-(brain|production-scenarios(-capacity)?|production-resource-authority|housing-demand|housing-funding|food-infrastructure|" +
      "economy-forecast-(scenarios|budget)|opening-bootstrap-scenarios|" +
      "resource-forecast|resource-service-manager|pressure-strategy-scenarios|victory-route-scenarios|victory-pressure-scenarios)",
    "ai-(tactics-(manager|combat)|adaptation-(manager|queue|scenarios)|saved-continuation)",
    "validate-ai-runtime-browser-test-config",
    "ai-profile-defaults",
    "player-ai-controller\\.agent\\.static"
  ];
  const includeAuthored =
    includesAuthoredTactics ||
    includesAuthoredAdaptation ||
    includesAuthoredProduction ||
    includesAuthoredEconomySupply ||
    includesAuthoredEconomyForecast ||
    includesAuthoredOpeningBootstrap ||
    includesAuthoredResourceService ||
    includesAuthoredPressureStrategy ||
    includesAuthoredVictoryRoute;
  const focusedSelection =
    recoveryReservationsPureSelection(input.rows, cases) ??
    mixedFocusedPureSelection(input.rows, cases) ??
    accessPureSelection(input.rows, cases) ??
    scoutingPureSelection(input.rows, cases) ??
    placementPureSelection(input.rows, cases) ??
    fortificationPureSelection(input.rows, cases) ??
    transportPureSelection(input.rows, cases) ??
    combatPureSelection(input.rows, cases) ??
    strategyPureSelection(input.rows, cases) ??
    lifecyclePureSelection(input.rows, cases) ??
    debugPureSelection(input.rows, cases) ??
    classicPureSelection(input.rows, cases) ??
    economyPureSelection(input.rows) ??
    productionPureSelection(input.rows) ??
    technologyPureSelection(input.rows) ??
    authorityPureSelection(input.rows);
  const testPathPattern =
    focusedSelection?.testPathPattern ??
    `(${[...baseTestNames, ...(includeAuthored ? authoredTestNames : [])].join("|")})\\.spec\\.ts$`;
  const { command, evidence, counts } = runPureJestWithScenarioEvidence({
    workspaceRoot,
    environment,
    testPathPattern,
    scenarioIds: input.rows.map((row) => row.id),
    cases,
    ...(focusedSelection
      ? {
          projects: [...focusedSelection.projects],
          ...("fileSelections" in focusedSelection ? { fileSelections: focusedSelection.fileSelections } : {}),
          ...("testNamePattern" in focusedSelection && focusedSelection.testNamePattern
            ? { testNamePattern: focusedSelection.testNamePattern }
            : {})
        }
      : {})
  });
  const report = {
    schemaVersion: 1,
    status: command.status === 0 && evidence.missingScenarioIds.length === 0 ? "passed" : "failed",
    suite: input.suite,
    manifestVersion: manifest.manifestVersion,
    candidate: input.candidate ?? readHead(),
    dirtySourceDigest: workingTreeDigest,
    fixtureDigest,
    baseline: input.baseline ?? null,
    rows: input.rows.map((row) => row.id),
    pureScenarioEvidence: evidence,
    contexts: input.rows
      .filter((row) => pureFixtureReference(row, fixtureDirectory))
      .map((row) => ({
        scenarioId: row.id,
        ...readJson(join(fixtureDirectory, pureFixtureReference(row, fixtureDirectory)), 1024 * 1024).context
      })),
    workCounts: {
      scenarios: input.rows.length,
      testSuites: counts.testSuites,
      tests: counts.tests,
      decisions: 0,
      ticks: 0
    },
    process: { exitCode: command.status, signal: command.signal, stdout: command.stdout, stderr: command.stderr }
  };
  if (command.error) throw command.error;
  if (report.status !== "passed") process.exitCode = 1;
  return report;
}

async function invokeRuntimeHarness(input, context) {
  const { fixtureDirectory } = context;
  const runId = input.options?.["run-id"] ?? process.env.AI_SKIRMISH_MATRIX_RUN_ID ?? null;
  if (runId !== null && (typeof runId !== "string" || !/^[A-Za-z0-9._-]{1,100}$/.test(runId))) {
    throw new Error("invalid_skirmish_matrix_run_id");
  }
  const shards = planRuntimeExecutionShards(input.rows, fixtureDirectory, input.diagnosticSelection ?? null);
  if (shards.length <= 1) return invokeSingleRuntimeShard(input, context, runId);

  const startedAt = performance.now();
  const workingTreeSource = readWorkingTreeSource();
  const workingTreeDigest = workingTreeSource.length > 0 ? digestString(workingTreeSource) : null;
  const shardEntries = [];
  for (const [index, shard] of shards.entries()) {
    const modeLabel = shard.requiresMultiplayer ? "multiplayer" : "singleplayer";
    const idList = shard.rows.map((row) => row.id).join(", ");
    process.stdout.write(
      `[AI runtime ${index + 1}/${shards.length}] ${shard.group} (${modeLabel}, ${shard.rows.length}: ${idList})\n`
    );
    const shardReport = await invokeSingleRuntimeShard({ ...input, rows: shard.rows }, context, runId);
    shardEntries.push({ shard, report: shardReport });
    const scenarios = shardReport.runtime?.scenarios ?? [];
    const passed = scenarios.filter((entry) => entry.passed).length;
    const failed = scenarios.filter((entry) => !entry.passed);
    const notRun = Math.max(0, shard.rows.length - scenarios.length);
    const seconds = (shardReport.execution.wallMs / 1000).toFixed(1);
    process.stdout.write(`  -> ${passed} passed, ${failed.length} failed, ${notRun} not run (${seconds}s)\n`);
    for (const failure of failed) {
      const detail = (failure.failures?.[0] ?? "failed").slice(0, 140);
      process.stdout.write(`     FAIL ${failure.scenarioId}: ${detail}\n`);
    }
  }
  const wallMs = Math.round(performance.now() - startedAt);
  const merged = mergeRuntimeShardReports(shardEntries, input, context, runId, workingTreeDigest, wallMs);
  if (merged.status !== "passed" && merged.status !== "diagnostic_passed") process.exitCode = 1;
  return merged;
}

async function invokeSingleRuntimeShard(input, context, runId) {
  const { manifest, workspaceRoot, fixtureDirectory } = context;
  const startedAt = performance.now();
  const fixtures = [
    ...new Map<string, ReturnType<typeof readNativeScenarioFixture>>(
      input.rows.map((row) => {
        const reference = runtimeFixtureReference(row);
        return [reference, readNativeScenarioFixture(fixtureDirectory, reference)];
      })
    ).values()
  ];
  validateRuntimePreLaunchGuard({
    rows: input.rows,
    fixtures,
    reviewedBudgets: loadReviewedRuntimeBudgets(fixtureDirectory),
    diagnosticSelection: input.diagnosticSelection ?? null
  });
  const workingTreeSource = readWorkingTreeSource();
  const workingTreeDigest = workingTreeSource.length > 0 ? digestString(workingTreeSource) : null;
  const fixtureDigest = digestString(JSON.stringify(fixtures));
  const fixtureIdentityDigests = [
    ...new Map<string, { reference: string; digest: string }>(
      input.rows.map((row) => {
        const reference = runtimeFixtureReference(row);
        const fixture = readNativeScenarioFixture(fixtureDirectory, reference);
        return [
          reference,
          { reference, digest: `sha256:${createHash("sha256").update(JSON.stringify(fixture)).digest("hex")}` }
        ];
      })
    ).values()
  ].sort((left, right) => left.reference.localeCompare(right.reference));
  const scenarioSources = input.rows.map((row) => {
    const reference = runtimeFixtureReference(row);
    const fixture = readNativeScenarioFixture(fixtureDirectory, reference);
    return { scenarioId: row.id, group: row.group, reference, map: fixture.recipe.mapLabel };
  });
  const resultArtifact = createRuntimeResultPath(
    workspaceRoot,
    process.env.AI_SKIRMISH_RUNTIME_RESULTS_DIRECTORY || join(workspaceRoot, "tmp/ai-skirmish-runtime-results")
  );
  const sourceRevision = input.candidate ?? readHead();
  const requiresMultiplayer = requiresMultiplayerForRuntime(fixtures, input.diagnosticSelection);
  const requestPath = `${resultArtifact}.request.json`;
  const requestDigest = writeRuntimeRequest(requestPath, {
    schemaVersion: 1,
    sourceRevision,
    dirtySourceDigest: workingTreeDigest,
    fixtureDigest,
    seed: input.seed ?? null,
    scenarioIds: input.rows.map((row) => row.id),
    diagnosticSelection: input.diagnosticSelection ?? undefined,
    fixtures
  });
  const environment = {
    ...process.env,
    ...(requiresMultiplayer ? { AI_MULTIPLAYER_E2E: "1" } : {}),
    AI_SKIRMISH_RUNTIME_RESULT_PATH: resultArtifact,
    AI_SKIRMISH_RUNTIME_REQUEST: "",
    AI_SKIRMISH_RUNTIME_REQUEST_PATH: requestPath,
    AI_SKIRMISH_RUNTIME_REQUEST_SHA256: requestDigest
  };
  const playwrightArgs = [
    "exec",
    "playwright",
    "test",
    "apps/portal-e2e/src/e2e/probable-waffle/skirmish/ai/runner/skirmish-ai-runtime.spec.ts",
    `--config=apps/portal-e2e/${requiresMultiplayer ? "playwright.multiplayer.config.ts" : "playwright.config.ts"}`,
    "--workers=1"
  ];
  const invocation = pnpmInvocation(playwrightArgs);
  const command = await spawnStreamingRuntime(invocation.command, invocation.args, {
    cwd: workspaceRoot,
    env: environment,
    maxBuffer: 32 * 1024 * 1024,
    timeout: 30 * 60 * 1000
  });
  const wallMs = Math.round(performance.now() - startedAt);
  // Assemble any incremental per-fixture parts if Playwright exited before afterAll could run.
  assembleRuntimeParts(resultArtifact, {
    sourceRevision,
    dirtySourceDigest: workingTreeDigest,
    fixtureDigest,
    diagnosticSelection: input.diagnosticSelection ?? null
  });
  const result = readRuntimeResultOutcome(
    resultArtifact,
    {
      sourceRevision,
      dirtySourceDigest: workingTreeDigest,
      fixtureDigest
    },
    { expandExternalVariants: false }
  );
  const runtimeReport = result.report;
  const report = {
    schemaVersion: 1,
    ...(command.error || result.reason
      ? {
          reason: command.error ? `runtime_process_error:${command.error.message}` : result.reason
        }
      : {}),
    status: input.diagnosticSelection
      ? command.status === 0 && runtimeReport?.status === "diagnostic_passed"
        ? "diagnostic_passed"
        : "diagnostic_failed"
      : command.status === 0 && runtimeReport?.status === "passed"
        ? "passed"
        : "failed",
    suite: input.suite,
    manifestVersion: manifest.manifestVersion,
    candidate: input.candidate ?? readHead(),
    dirtySourceDigest: workingTreeDigest,
    fixtureDigest,
    fixtureIdentityDigests,
    scenarioSources,
    runId,
    seed: input.seed ?? null,
    diagnosticSelection: input.diagnosticSelection ?? null,
    baseline: input.baseline ?? null,
    rows: input.rows.map((row) => row.id),
    contexts: input.rows.map((row) => ({
      scenarioId: row.id,
      ...readNativeScenarioFixture(fixtureDirectory, runtimeFixtureReference(row)).context
    })),
    workCounts: {
      scenarios: input.rows.length,
      testSuites: runtimeReport ? 1 : 0,
      tests: runtimeReport ? 1 : 0,
      decisions: runtimeReport?.workCounts?.decisions ?? 0,
      ticks: runtimeReport?.workCounts?.ticks ?? 0
    },
    execution: { wallMs, processStarts: 1, resultArtifact },
    runtime: runtimeReport,
    process: { exitCode: command.status, signal: command.signal, stdout: command.stdout, stderr: command.stderr }
  };
  if (report.workCounts.decisions <= 0 || report.workCounts.ticks <= 0) {
    report.status = "failed";
  }
  if (report.status !== "passed" && report.status !== "diagnostic_passed") process.exitCode = 1;
  return report;
}

export { pnpmInvocation } from "../shared/command-invocation.ts";

export function requiresMultiplayerForRuntime(fixtures, diagnosticSelection) {
  return (
    diagnosticSelection?.requiresMultiplayer ?? fixtures.some((fixture) => fixture.recipe.requiresMultiplayer === true)
  );
}
