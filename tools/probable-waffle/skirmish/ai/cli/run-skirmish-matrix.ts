#!/usr/bin/env node
import { encodeRuntimeArtifact } from "../shared/transport/skirmish-ai-runtime-artifact-codec.ts";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { invokeHarness } from "../matrix/skirmish-matrix-execution.ts";
import { buildSkirmishShardIndex } from "../matrix/skirmish-shard-index.ts";
import { selectedMatrixIds, summarizeMatrixRun } from "../matrix/skirmish-matrix-summary.ts";
import { safeReference, validateManifest } from "../scenarios/validation/skirmish-matrix-fixtures.ts";
import {
  digestString,
  isRecord,
  readHead,
  readJson,
  readWorkingTreeSource,
  required,
  requireEnum,
  requireInteger,
  resolveExplicitPath,
  workspaceRoot
} from "../matrix/skirmish-matrix-io.ts";

const args = parseArguments(process.argv.slice(2));
if (args.help === true) {
  process.stdout.write(helpText());
  process.exit(0);
}
const manifestPath = args.manifest
  ? resolveExplicitPath(args.manifest)
  : join(workspaceRoot, "tools/probable-waffle/skirmish/ai/testing/fixtures/skirmish-scenario-manifest.json");
const fixtureDirectory = dirname(manifestPath);
const reportDirectory = args.output ? resolveExplicitPath(args.output) : join(workspaceRoot, "tmp/ai-skirmish-matrix");
const manifest = readJson(manifestPath, 4 * 1024 * 1024);
const matrixContext = { manifest, workspaceRoot, fixtureDirectory };

try {
  validateManifest(manifest, fixtureDirectory);
  const result = await dispatch(args);
  if (result) writeReport(result);
} catch (error) {
  const report = {
    schemaVersion: 1,
    status: "failed",
    reason: error instanceof Error ? error.message : String(error),
    rows: selectedMatrixIds(manifest, args),
    workCounts: { scenarios: 0, decisions: 0, ticks: 0 }
  };
  writeReport(report);
  process.stderr.write(`${report.reason}\n`);
  process.exitCode = 1;
}

async function dispatch(options) {
  requireEnum(options.mode ?? "pure", ["pure"], "mode");
  if (options.variant || options.repetition || options.suite || options.candidate) {
    throw new Error("browser_matrix_retired: select a pure scenario");
  }
  if (options["compare-bundle"]) return compareBundles(options);
  if (options["replay-bundle"]) return replayBundle(options);
  const ids = String(options.scenarios ?? options.scenario ?? "").split(",").map((id) => id.trim());
  if (ids.includes("") || new Set(ids).size !== ids.length) throw new Error("invalid_scenario_selection");
  const rows = ids.map(scenarioRow);
  const seed = requireInteger(options.seed ?? manifest.defaultSeeds[0], "seed", 0, Number.MAX_SAFE_INTEGER);
  return invokeHarness({ suite: ids.length === 1 ? "single" : "selection", rows, seed, options }, matrixContext);
}

function replayBundle(options) {
  const artifactPath = resolveExplicitPath(options["replay-bundle"]);
  const artifact = readJson(artifactPath, 16 * 1024 * 1024);
  validateArtifact(artifact);
  if (artifact.manifest.replayInputs.sourceRevision !== readHead()) {
    throw new Error(`replay_source_not_checked_out:${artifact.manifest.replayInputs.sourceRevision}`);
  }
  const currentWorkingTreeSource = readWorkingTreeSource();
  const currentDirtySourceDigest = currentWorkingTreeSource.length > 0 ? digestString(currentWorkingTreeSource) : null;
  if (artifact.manifest.replayInputs.dirtySourceDigest !== currentDirtySourceDigest) {
    throw new Error("replay_dirty_source_not_checked_out");
  }
  if (
    artifact.manifest.completeness.observation !== "complete" ||
    artifact.manifest.completeness.priorState !== "complete"
  ) {
    throw new Error("replay_not_exact:missing_history");
  }
  if (artifact.manifest.kind === "runtime") {
    const snapshotDigest = digestString(JSON.stringify(artifact.payload));
    const inputDigest = digestString(
      JSON.stringify({ observation: artifact.payload.observation, outcomes: artifact.payload.outcomes })
    );
    if (
      artifact.manifest.replayInputs.snapshotDigest !== snapshotDigest ||
      artifact.manifest.replayInputs.inputDigest !== inputDigest
    ) {
      throw new Error("replay_runtime_digest_mismatch");
    }
  }
  const untilTick =
    options["until-tick"] === undefined
      ? null
      : requireInteger(options["until-tick"], "until-tick", 0, Number.MAX_SAFE_INTEGER);
  const breakOn = options["break-on"] ?? null;
  if (breakOn !== null)
    requireEnum(
      breakOn,
      ["duplicate_effect", "progress_overdue", "mission_cancelled", "command_rejected", "decision_complete"],
      "break-on"
    );
  if (options["emit-fixture"]) {
    const destination = resolveExplicitPath(options["emit-fixture"]);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(
      destination,
      `${JSON.stringify({ schemaVersion: 1, provenance: artifact.manifest.replayInputs, payload: artifact.payload }, null, 2)}\n`,
      { flag: "wx" }
    );
  }
  return invokeHarness(
    {
      suite: "replay",
      rows: [scenarioRow(artifact.manifest.replayInputs.scenarioId)],
      options: { ...options, untilTick, breakOn, artifactPath }
    },
    matrixContext
  );
}

function compareBundles(options) {
  const original = readJson(resolveExplicitPath(options["compare-bundle"]), 16 * 1024 * 1024);
  const candidate = readJson(resolveExplicitPath(required(options["with-bundle"], "with-bundle")), 16 * 1024 * 1024);
  validateArtifact(original);
  validateArtifact(candidate);
  const inputDifference = firstDifference(original.manifest.replayInputs, candidate.manifest.replayInputs);
  const outputDifference = inputDifference
    ? null
    : firstDifference(comparisonOutput(original), comparisonOutput(candidate));
  return {
    schemaVersion: 1,
    status: "compared",
    classification: inputDifference ? "changed_input" : outputDifference ? "same_input_divergence" : "same",
    firstDifference: inputDifference ?? outputDifference,
    firstTick: firstCheckpointDifferenceTick(original, candidate) ?? original.manifest.replayInputs.tick ?? null,
    workCounts: { scenarios: 1, decisions: 0, ticks: 0 }
  };
}

function comparisonOutput(artifact) {
  return artifact.manifest.kind === "decision"
    ? (artifact.payload.expectedResult ?? null)
    : {
        authoritativeProjection: artifact.payload.authoritativeProjection,
        outcomes: artifact.payload.outcomes,
        controllerState: artifact.payload.controllerState
      };
}

function firstCheckpointDifferenceTick(original, candidate) {
  const left = original.manifest.replayInputs.expectedCheckpoints ?? [];
  const right = candidate.manifest.replayInputs.expectedCheckpoints ?? [];
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    if (firstDifference(left[index], right[index])) return left[index]?.tick ?? right[index]?.tick ?? null;
  }
  return null;
}

function scenarioRow(id) {
  if (id === null) throw new Error("bundle_has_no_scenario_id");
  const row = manifest.rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`unknown_scenario:${id}`);
  return row;
}

function validateArtifact(value) {
  if (!value || typeof value !== "object" || !value.manifest || !value.payload)
    throw new Error("malformed_repro_artifact");
  const bundle = value.manifest;
  if (bundle.schemaVersion !== 1 || (bundle.kind !== "decision" && bundle.kind !== "runtime"))
    throw new Error("unsupported_repro_version");
  if (
    !bundle.replayInputs ||
    !safeReference(bundle.replayInputs.snapshotReference) ||
    !safeReference(bundle.replayInputs.inputReference)
  )
    throw new Error("unsafe_repro_reference");
  if (containsMarkup(value)) throw new Error("unsafe_repro_markup");
}

function containsMarkup(value) {
  if (typeof value === "string") return /<\/?[a-z]|on[a-z]+\s*=|javascript:/i.test(value);
  if (Array.isArray(value)) return value.some(containsMarkup);
  return value && typeof value === "object" ? Object.values(value).some(containsMarkup) : false;
}

function firstDifference(expected, actual, path = "$") {
  if (Object.is(expected, actual)) return null;
  if (Array.isArray(expected) && Array.isArray(actual)) {
    for (let index = 0; index < Math.max(expected.length, actual.length); index += 1) {
      const difference = firstDifference(expected[index], actual[index], `${path}[${index}]`);
      if (difference) return difference;
    }
    return null;
  }
  if (isRecord(expected) && isRecord(actual)) {
    for (const key of [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort()) {
      const difference = firstDifference(expected[key], actual[key], `${path}.${key}`);
      if (difference) return difference;
    }
    return null;
  }
  return { path, expected, actual };
}

function parseArguments(tokens: string[]): Record<string, string | true> {
  const parsed: Record<string, string | true> = {};
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith("--")) throw new Error(`unexpected_argument:${token}`);
    const key = token.slice(2);
    const next = tokens[index + 1];
    if (!next || next.startsWith("--")) parsed[key] = true;
    else {
      parsed[key] = next;
      index += 1;
    }
  }
  return parsed;
}

function helpText() {
  return "Select pure AI checks with --scenario ID or --scenarios ID,ID [--seed INTEGER].";
}

function writeReport(report) {
  mkdirSync(reportDirectory, { recursive: true });
  const name = `${Date.now()}-${report.status ?? "report"}.json`;
  const path = join(reportDirectory, name);
  // Preserve shared captures in storage too; expanding them again would recreate the V8 string-length failure.
  writeFileSync(path, `${JSON.stringify(encodeRuntimeArtifact(report, path))}\n`);
  process.stdout.write(`${relative(workspaceRoot, path)}\n`);
  if (report.runtime || report.reason) {
    const indexDirectory = join(reportDirectory, "indexes");
    mkdirSync(indexDirectory, { recursive: true });
    const indexPath = join(indexDirectory, name);
    const index = buildSkirmishShardIndex(report, relative(workspaceRoot, path));
    writeFileSync(indexPath, `${JSON.stringify(index, null, 2)}\n`);
    process.stdout.write(`${relative(workspaceRoot, indexPath)}\n`);
  }
  process.stdout.write(`${summarizeMatrixRun(report).join("\n")}\n`);
}
