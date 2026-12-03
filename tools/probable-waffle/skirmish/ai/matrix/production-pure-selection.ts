/** Existing pure/component owners for the reviewed production scenarios. Each ID remains independently selectable. */
const scenarioTestPaths: Readonly<Record<string, readonly string[]>> = {
  "PRO-01": ["ai-production-scenarios"],
  "PRO-02": ["ai-production-scenarios-capacity"],
  "PRO-03": ["ai-production-scenarios-policy"],
  "PRO-04": ["ai-production-scenarios"],
  "PRO-05": ["ai-production-scenarios-capacity"],
  "PRO-06": ["ai-production-scenarios-policy"],
  "PRO-07": ["ai-production-resource-authority", "shared-queue-resource"],
  "H-17": ["ai-production-scenarios-capacity", "production-spatial-spawn", "mutate-shared-queue-item"]
};

const phaserBoundIds = new Set(["PRO-07", "H-17"]);

/** Return null for mixed or unknown selections so their existing suite routing stays intact. */
export function productionPureSelection(rows: readonly { id: string; group: string }[]) {
  if (!rows.length || rows.some((row) => row.group !== "production" && row.id !== "H-17")) return null;
  if (rows.some((row) => !scenarioTestPaths[row.id])) return null;
  const paths = rows.flatMap((row) => scenarioTestPaths[row.id] ?? []);
  const pathsPattern = [...new Set(paths)].join("|");
  const idsPattern = rows.map((row) => row.id).join("|");
  const includesPhaser = rows.some((row) => phaserBoundIds.has(row.id));
  return {
    testPathPattern: `(${pathsPattern})\\.spec\\.ts$`,
    // When H-17 pulls Phaser component specs (production-spatial-spawn / mutate-shared-queue-item), omit testNamePattern
    // so those native component specs run alongside the H-17 pure test.
    ...(includesPhaser
      ? { projects: ["gameplay", "phaser"] as const }
      : {
          testNamePattern: `(?:^|[^A-Z0-9])(?:${idsPattern})(?:$|[^A-Z0-9])`,
          projects: ["gameplay"] as const
        })
  };
}
