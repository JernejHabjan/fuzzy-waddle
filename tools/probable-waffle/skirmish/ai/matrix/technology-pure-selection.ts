/** Existing pure/component owners for TECH-01..TECH-06. Each ID remains independently selectable. */
const scenarioTestPaths: Readonly<Record<string, readonly string[]>> = {
  "TECH-01": ["ai-adaptation-manager"],
  "TECH-02": ["ai-adaptation-manager", "ai-technology-component"],
  "TECH-03": ["ai-adaptation-scenarios"],
  "TECH-04": ["ai-adaptation-scenarios", "ai-adaptation-manager"],
  "TECH-05": ["ai-adaptation-queue", "ai-adaptation-manager", "ai-technology-component"],
  "TECH-06": ["ai-adaptation-scenarios"]
};

const phaserBoundIds = new Set(["TECH-02", "TECH-05"]);

/** Return null for mixed or unknown selections so their existing suite routing stays intact. */
export function technologyPureSelection(rows: readonly { id: string; group: string }[]) {
  if (!rows.length || rows.some((row) => row.group !== "technology")) return null;
  if (rows.some((row) => !scenarioTestPaths[row.id])) return null;
  const paths = rows.flatMap((row) => scenarioTestPaths[row.id] ?? []);
  const pathsPattern = [...new Set(paths)].join("|");
  const idsPattern = rows.map((row) => row.id).join("|");
  const includesPhaser = rows.some((row) => phaserBoundIds.has(row.id));
  return {
    testPathPattern: `(${pathsPattern})\\.spec\\.ts$`,
    testNamePattern: `(?:^|[^A-Z0-9])(?:${idsPattern})(?:$|[^A-Z0-9])`,
    projects: includesPhaser ? (["gameplay", "phaser"] as const) : (["gameplay"] as const)
  };
}
