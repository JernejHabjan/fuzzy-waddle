import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { expect, test } from "@playwright/test";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import type { RuntimeFixture } from "../contracts/skirmish-ai-runtime-fixture";
import type { RuntimeVariantResult } from "./skirmish-ai-runtime-variant-result";
import { evaluateScenario } from "../evaluation/controls/skirmish-ai-runtime-evaluation";
import { evaluateRuntimeVariant } from "../evaluation/controls/skirmish-ai-runtime-variant-evaluation";
import { parseRequest } from "./skirmish-ai-runtime-request-parser";
import { runRegisteredRuntimeVariant } from "../setup/skirmish-ai-runtime-registered-variant";
import { abortedFocusedResults, focusedRuntimeRuns } from "./skirmish-ai-runtime-focused-runs";
import { checkRuntimeProductionReportBridge } from "../production/evidence/skirmish-ai-runtime-production-report";
import { publishRuntimeResult } from "./skirmish-ai-runtime-result-output";
import { readRuntimeRequestText } from "@fuzzy-waddle/probable-waffle-skirmish-ai-tools/shared/transport/skirmish-ai-runtime-request-transport";
import { skirmishRuntimeTestTimeoutMs } from "@fuzzy-waddle/probable-waffle-skirmish-ai-tools/shared/transport/skirmish-ai-runtime-timeout";
import {
  assembleRuntimeParts,
  runtimePartPath,
  writeRuntimePart
} from "@fuzzy-waddle/probable-waffle-skirmish-ai-tools/shared/transport/skirmish-ai-runtime-parts";

const runtimeRequestText = readRuntimeRequestText(process.env);
const resultArtifactPath = process.env.AI_SKIRMISH_RUNTIME_RESULT_PATH;

if (!runtimeRequestText) {
  test.skip(true, "The skirmish AI runtime driver is invoked only by the matrix runner.");
  test("executes selected AI scenarios in real lobby-started Phaser matches", async () => {
    // Skipped when invoked outside the matrix runner.
  });
} else {
  const request = parseRequest(runtimeRequestText);
  validateDirectRuntimeRequest(runtimeRequestText);
  const fixtureGroups = groupScenariosByFixture(request.scenarioIds, request.fixtures);
  const focusedHostIds = new Set([
    "ECO-01",
    "ECO-02",
    "ECO-03",
    "ECO-05",
    "ECO-06",
    "ECO-07",
    "ECO-08",
    "H-16",
    "H-18",
    "PRO-07",
    "TECH-01",
    "TECH-03",
    "TECH-04",
    "TECH-06",
    "H-06",
    "H-07"
  ]);
  const useFocusedHost =
    request.scenarioIds.every((id) => focusedHostIds.has(id)) &&
    fixtureGroups.every(
      ({ fixture }) =>
        fixture.recipe.aiPlayerNumber === 2 &&
        !fixture.recipe.requiresMultiplayer &&
        fixture.recipe.variants.every(
          (variant) =>
            !variant.requiresMultiplayer && !variant.additionalAiPlayers?.length && !variant.lobbyTeams?.length
        )
    );
  let focusedContext: BrowserContext | undefined;
  let focusedPage: Page | undefined;
  const runSelectedVariant = async (
    browser: Browser,
    fixture: RuntimeFixture,
    variant: RuntimeFixture["recipe"]["variants"][number]
  ) => {
    if (!useFocusedHost) return runRegisteredRuntimeVariant(browser, fixture, variant, request);
    if (!focusedPage) {
      const baseURL = test.info().project.use.baseURL;
      if (typeof baseURL !== "string") throw new Error("runtime_direct_base_url_missing");
      focusedContext = await browser.newContext({ baseURL });
      focusedPage = await focusedContext.newPage();
    }
    try {
      return await runRegisteredRuntimeVariant(browser, fixture, variant, request, focusedPage);
    } catch (error) {
      // A timed-out scene can still have outstanding async work. Destroy its entire realm before retrying another case.
      await focusedContext?.close();
      focusedContext = undefined;
      focusedPage = undefined;
      throw error;
    }
  };
  test.afterAll(async () => {
    await focusedContext?.close();
    focusedContext = undefined;
    focusedPage = undefined;
  });
  const groupByTitle = new Map<
    string,
    {
      partIndex: number;
      scenarioIds: string[];
      deferred?: boolean;
      partial?: { fixture: RuntimeFixture; executed: RuntimeVariantResult[]; errors: string[] };
    }
  >();

  test.afterEach(({ browserName }, testInfo) => {
    void browserName;
    if (!resultArtifactPath) return;
    const entry = groupByTitle.get(testInfo.title);
    if (!entry || existsSync(runtimePartPath(resultArtifactPath, entry.partIndex))) return;
    if (entry.deferred && testInfo.status === "passed") return;
    const reason =
      testInfo.status === "timedOut"
        ? `runtime_test_timeout:${testInfo.timeout}ms`
        : `runtime_test_${testInfo.status}:${(testInfo.error?.message ?? "aborted").slice(0, 200)}`;
    const executed = entry.partial?.executed ?? [];
    const abortedResults = entry.partial
      ? abortedFocusedResults(entry.partial.fixture, entry.scenarioIds, executed, [reason, ...entry.partial.errors])
      : entry.scenarioIds.map((scenarioId) => ({
          scenarioId,
          passed: false,
          failures: [reason],
          variants: [] as RuntimeVariantResult[]
        }));
    writeRuntimePart(resultArtifactPath, entry.partIndex, buildPartReport(request, abortedResults, executed));
  });

  test.afterAll(async () => {
    await focusedContext?.close();
    if (!resultArtifactPath) return;
    assembleRuntimeParts(resultArtifactPath, {
      sourceRevision: request.sourceRevision,
      dirtySourceDigest: request.dirtySourceDigest,
      fixtureDigest: request.fixtureDigest,
      diagnosticSelection: request.diagnosticSelection ?? null
    });
  });

  for (const [partIndex, group] of fixtureGroups.entries()) {
    const title = `executes AI runtime [${group.scenarioIds.join(", ")}]`;
    const { variants: applicableVariants, split } = focusedRuntimeRuns(
      group.fixture,
      group.scenarioIds,
      request.diagnosticSelection
    );
    const selectedVariantHorizons = applicableVariants.map((variant) => {
      const variantScenarioIds = group.scenarioIds.filter(
        (scenarioId) => variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId)
      );
      const checkpointTicks = variant.checkpointTicks ?? group.fixture.recipe.checkpointTicks;
      return Math.max(
        ...variantScenarioIds.map(
          (scenarioId) => group.fixture.assertions[scenarioId]?.maximumTick ?? checkpointTicks.at(-1) ?? 0
        )
      );
    });
    const maximumVariantTicks = Math.max(0, ...selectedVariantHorizons);
    if (split) {
      test.describe.serial(title, () => {
        test.describe.configure({ retries: 0 });
        const executed: RuntimeVariantResult[] = [];
        const fixtureErrors: string[] = [];
        for (const variant of applicableVariants) {
          for (let repetition = 1; repetition <= (variant.repetitions ?? 1); repetition += 1) {
            const variantTitle = `${title} ${variant.id} repetition ${repetition}`;
            groupByTitle.set(variantTitle, {
              partIndex,
              scenarioIds: group.scenarioIds,
              deferred: true,
              partial: { fixture: group.fixture, executed, errors: fixtureErrors }
            });
            test(variantTitle, async ({ browser }) => {
              test.setTimeout(skirmishRuntimeTestTimeoutMs(1, maximumVariantTicks));
              try {
                executed.push({ ...(await runSelectedVariant(browser, group.fixture, variant)), repetition });
              } catch (error) {
                fixtureErrors.push(
                  `runtime_variant_failed:${variant.id}:${repetition}:${(error instanceof Error
                    ? error.message
                    : String(error)
                  ).slice(0, 1024)}`
                );
              }
            });
          }
        }
        const evaluationTitle = `${title} complete recipe`;
        groupByTitle.set(evaluationTitle, {
          partIndex,
          scenarioIds: group.scenarioIds,
          partial: { fixture: group.fixture, executed, errors: fixtureErrors }
        });
        test(evaluationTitle, () => {
          test.setTimeout(skirmishRuntimeTestTimeoutMs(1, maximumVariantTicks));
          finishFixture(request, group.fixture, group.scenarioIds, executed, fixtureErrors, partIndex);
        });
      });
      continue;
    }
    groupByTitle.set(title, { partIndex, scenarioIds: group.scenarioIds });
    test(title, async ({ browser }) => {
      const { fixture, scenarioIds } = group;
      const variantRuns = applicableVariants.reduce(
        (count, variant) => count + (request.diagnosticSelection ? 1 : (variant.repetitions ?? 1)),
        0
      );
      test.setTimeout(skirmishRuntimeTestTimeoutMs(variantRuns, maximumVariantTicks));

      const executed: RuntimeVariantResult[] = [];
      const fixtureErrors: string[] = [];
      for (const variant of applicableVariants) {
        for (let repetition = 1; repetition <= (variant.repetitions ?? 1); repetition += 1) {
          if (request.diagnosticSelection && repetition !== request.diagnosticSelection.repetition) continue;
          try {
            executed.push({ ...(await runSelectedVariant(browser, fixture, variant)), repetition });
          } catch (error) {
            fixtureErrors.push(
              `runtime_variant_failed:${variant.id}:${repetition}:${(error instanceof Error
                ? error.message
                : String(error)
              ).slice(0, 1024)}`
            );
          }
        }
      }

      finishFixture(request, fixture, scenarioIds, executed, fixtureErrors, partIndex);
    });
  }
}

/** Fail before creating a game host, including when Playwright is invoked without the matrix CLI. */
function validateDirectRuntimeRequest(requestText: string): void {
  let directory = process.cwd();
  const validator = "tools/probable-waffle/skirmish/ai/cli/validate-skirmish-runtime-request.ts";
  while (!existsSync(join(directory, validator))) {
    const parent = dirname(directory);
    if (parent === directory) throw new Error("prelaunch_workspace_not_found");
    directory = parent;
  }
  const result = spawnSync(process.execPath, [join(directory, validator)], {
    cwd: directory,
    input: requestText,
    encoding: "utf8",
    maxBuffer: 1024 * 1024,
    timeout: 10000
  });
  if (result.error || result.status !== 0) {
    throw new Error(`prelaunch_direct_request_rejected:${result.error?.message ?? result.stderr.trim()}`);
  }
}

function finishFixture(
  request: ReturnType<typeof parseRequest>,
  fixture: RuntimeFixture,
  scenarioIds: readonly string[],
  executed: RuntimeVariantResult[],
  fixtureErrors: string[],
  partIndex: number
): void {
  const scenarioResults = scenarioIds.map((scenarioId) => {
    const applicableVariantIds = new Set(
      fixture.recipe.variants
        .filter((variant) => variant.scenarioIds === undefined || variant.scenarioIds.includes(scenarioId))
        .map((variant) => variant.id)
    );
    const scenarioVariants = executed.filter((variant) => applicableVariantIds.has(variant.variantId));
    const bridgeFailures = scenarioVariants.flatMap((variant) =>
      checkRuntimeProductionReportBridge(scenarioId, variant)
    );
    const diagnosticVariant = scenarioVariants[0];
    const assertion = fixture.assertions[scenarioId];
    let failures: string[];
    try {
      failures = request.diagnosticSelection
        ? scenarioVariants.length === 1 && diagnosticVariant
          ? assertion
            ? evaluateRuntimeVariant(scenarioId, assertion, diagnosticVariant, fixture)
            : [`runtime_assertions_missing:${scenarioId}`]
          : ["diagnostic_variant_missing_or_ambiguous"]
        : evaluateScenario(scenarioId, fixture, scenarioVariants);
    } catch (error) {
      failures = [`runtime_oracle_failed:${(error instanceof Error ? error.message : String(error)).slice(0, 1024)}`];
    }
    failures.push(...bridgeFailures, ...fixtureErrors);
    return { scenarioId, passed: failures.length === 0, failures, variants: scenarioVariants };
  });

  const partReport = buildPartReport(request, scenarioResults, executed);
  for (const scenario of scenarioResults) {
    const detail = scenario.passed ? "" : ` -> ${(scenario.failures[0] ?? "failed").slice(0, 140)}`;
    process.stdout.write(`  [${scenario.passed ? "PASS" : "FAIL"}] ${scenario.scenarioId}${detail}\n`);
  }
  if (resultArtifactPath) {
    writeRuntimePart(resultArtifactPath, partIndex, partReport);
  } else {
    publishRuntimeResult(partReport, undefined);
  }
  expect(partReport.workCounts.decisions).toBeGreaterThan(0);
  expect(partReport.workCounts.ticks).toBeGreaterThan(0);
  expect(scenarioResults.flatMap((result) => result.failures)).toEqual([]);
}

function groupScenariosByFixture(
  scenarioIds: readonly string[],
  fixtures: readonly RuntimeFixture[]
): { fixture: RuntimeFixture; scenarioIds: string[] }[] {
  const groups: { fixture: RuntimeFixture; scenarioIds: string[] }[] = [];
  const byFixture = new Map<RuntimeFixture, { fixture: RuntimeFixture; scenarioIds: string[] }>();
  for (const scenarioId of scenarioIds) {
    const fixture = fixtures.find((candidate) => candidate.scenarioIds.includes(scenarioId));
    if (!fixture) throw new Error(`runtime_fixture_missing:${scenarioId}`);
    let group = byFixture.get(fixture);
    if (!group) {
      group = { fixture, scenarioIds: [] };
      byFixture.set(fixture, group);
      groups.push(group);
    }
    group.scenarioIds.push(scenarioId);
  }
  return groups;
}

function buildPartReport(
  request: ReturnType<typeof parseRequest>,
  scenarioResults: {
    scenarioId: string;
    passed: boolean;
    failures: string[];
    variants: RuntimeVariantResult[];
  }[],
  executed: readonly RuntimeVariantResult[]
) {
  const allPassed = scenarioResults.every((result) => result.passed);
  return {
    schemaVersion: 1 as const,
    sourceRevision: request.sourceRevision,
    dirtySourceDigest: request.dirtySourceDigest,
    fixtureDigest: request.fixtureDigest,
    status: request.diagnosticSelection
      ? allPassed
        ? ("diagnostic_passed" as const)
        : ("diagnostic_failed" as const)
      : allPassed
        ? ("passed" as const)
        : ("failed" as const),
    diagnosticSelection: request.diagnosticSelection ?? null,
    scenarios: scenarioResults,
    workCounts: {
      scenarios: scenarioResults.length,
      decisions: executed.reduce((sum, variant) => sum + (variant.checkpoints.at(-1)?.decisionSequence ?? 0), 0),
      ticks: executed.reduce((sum, variant) => sum + (variant.checkpoints.at(-1)?.tick ?? 0), 0)
    }
  };
}
