import { join } from "node:path";
import { readJson } from "../../matrix/skirmish-matrix-io.ts";
export function validateManifest(value, fixtureDirectory) {
  if (!value || value.schemaVersion !== 1 || value.manifestVersion !== "skirmish" || !Array.isArray(value.rows))
    throw new Error("malformed_manifest");
  if (value.rows.length !== value.requiredCaseCount || value.requiredCaseCount < 1)
    throw new Error(`manifest_case_count:${value.rows.length}`);
  const ids = new Set();
  for (const row of value.rows) {
    if (!row || typeof row.id !== "string" || !/^[A-Z]+-[0-9]{2}$/.test(row.id) || ids.has(row.id))
      throw new Error(`invalid_manifest_row:${row?.id ?? "unknown"}`);
    if (
      !Array.isArray(row.stages) ||
      row.stages.length === 0 ||
      row.stages.some((stage) => !Number.isSafeInteger(stage) || stage < 0 || stage > 15) ||
      !Array.isArray(row.drivers) ||
      row.drivers.length !== 1 ||
      row.drivers.some((driver) => driver !== "pure")
    ) {
      throw new Error(`incomplete_manifest_row:${row.id}`);
    }
    if (!safeReference(row.authoredFixture) || !row.authoredFixture.startsWith("pure/")) {
      throw new Error(`unsafe_authored_fixture_reference:${row.id}`);
    }
    const fixture = readJson(join(fixtureDirectory, row.authoredFixture), 1024 * 1024);
    if (fixture.driver !== "pure" || !Array.isArray(fixture.scenarioIds) || !fixture.scenarioIds.includes(row.id)) {
      throw new Error(`authored_fixture_identity_mismatch:${row.id}`);
    }
    ids.add(row.id);
  }
}

export function safeReference(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 512 &&
    !value.startsWith("/") &&
    !value.includes("..") &&
    !value.includes("\\") &&
    !value.includes(":")
  );
}
