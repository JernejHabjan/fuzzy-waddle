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
import { readPureFixtureCase } from "../scenarios/validation/pure-fixture-cases.ts";
import { digestString, readHead, readJson, readWorkingTreeSource } from "./skirmish-matrix-io.ts";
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
      mode: "pure",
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
        const reference = row.authoredFixture;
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
    const reference = row.authoredFixture;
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
      .filter((row) => row.authoredFixture)
      .map((row) => ({
        scenarioId: row.id,
        ...readJson(join(fixtureDirectory, row.authoredFixture), 1024 * 1024).context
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
