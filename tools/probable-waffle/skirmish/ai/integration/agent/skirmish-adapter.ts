import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Converts manifest-backed AI scenarios into generic retained verification commands. */
export function selectSkirmishScenarios(root, { mode, scenarioIds, seed }) {
  if (!Array.isArray(scenarioIds) || scenarioIds.length === 0 || new Set(scenarioIds).size !== scenarioIds.length)
    throw new Error("invalid_skirmish_scenarios");
  if (mode !== "pure") throw new Error(`invalid_skirmish_mode:${mode ?? "missing"}`);
  if (seed !== null && (!Number.isInteger(seed) || seed < 0)) throw new Error("invalid_skirmish_seed");
  const manifestPath = "tools/probable-waffle/skirmish/ai/testing/fixtures/skirmish-scenario-manifest.json";
  const manifest = readManifest(root, manifestPath);
  const rows = scenarioIds.map((id) => findScenario(manifest, id));
  for (const row of rows) {
    if (!fixtureMatches(manifest, row.authoredFixture, row.id)) {
      throw new Error(`skirmish_fixture_deferred:${row.id}`);
    }
  }
  const arguments_ = ["ai:skirmish:matrix", "--scenarios", scenarioIds.join(","), "--mode", mode];
  if (seed !== null) arguments_.push("--seed", String(seed));
  return {
    configured: true,
    manifest: [manifestPath],
    projects: ["probable-waffle-gameplay", "probable-waffle-phaser"],
    scenarios: rows.map((row) => row.id),
    checks: [
      {
        id: "skirmish-scenarios",
        projects: ["probable-waffle-gameplay", "probable-waffle-phaser"],
        commands: [{ executable: "pnpm", arguments: arguments_ }]
      }
    ]
  };
}

function readManifest(root, path) {
  try {
    const value = JSON.parse(readFileSync(resolve(root, path), "utf8"));
    if (!Array.isArray(value?.rows)) throw new Error();
    return { path, rows: value.rows, root };
  } catch {
    throw new Error("invalid_skirmish_manifest");
  }
}

function findScenario(manifest, id) {
  const row = manifest.rows.find((candidate) => candidate?.id === id);
  if (!row || !Array.isArray(row.drivers)) throw new Error(`unknown_skirmish_scenario:${id}`);
  return row;
}

function fixtureMatches(manifest, fixturePath, scenarioId) {
  if (typeof fixturePath !== "string") return false;
  try {
    const fixture = JSON.parse(
      readFileSync(resolve(manifest.root, "tools/probable-waffle/skirmish/ai/testing/fixtures", fixturePath), "utf8")
    );
    return fixture.driver === "pure" && Array.isArray(fixture.scenarioIds) && fixture.scenarioIds.includes(scenarioId);
  } catch {
    return false;
  }
}
