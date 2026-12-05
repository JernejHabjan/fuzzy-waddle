/** Existing pure owners for the reviewed economy scenarios. Each named test remains independently selectable. */
const scenarioTestPaths: Readonly<Record<string, readonly string[]>> = {
  "ECO-01": ["ai-resource-service-manager"],
  "ECO-02": ["ai-resource-service-manager"],
  "ECO-03": ["ai-economy-forecast-scenarios"],
  "ECO-04": ["ai-economy-forecast-scenarios", "ai-resource-forecast"],
  "ECO-05": ["ai-economy-forecast-scenarios", "ai-economy-forecast-budget"],
  "ECO-06": ["ai-resource-service-manager"],
  "ECO-07": ["ai-housing-demand"],
  "ECO-08": [
    "ai-opening-bootstrap-scenarios", "ai-macro-construction", "ai-macro-food-capacity", "ai-economy-policy",
    "ai-worker-recovery", "ai-recovery-manager", "ai-food-infrastructure"
  ],
  "H-16": ["ai-economy-forecast-budget", "ai-recovery-manager"],
  "H-18": ["ai-housing-demand", "ai-production-resource-authority", "ai-food-infrastructure"]
};

/** Return null for mixed or unknown selections so their existing suite routing stays intact. */
export function economyPureSelection(rows: readonly { id: string; group: string }[]) {
  if (!rows.length || rows.some((row) => row.group !== "economy" && !["H-16", "H-18"].includes(row.id)))
    return null;
  const paths = rows.flatMap((row) => scenarioTestPaths[row.id] ?? []);
  if (rows.some((row) => !scenarioTestPaths[row.id])) return null;
  const pathsPattern = [...new Set(paths)].join("|");
  const idsPattern = rows.map((row) => row.id).join("|");
  return {
    testPathPattern: `(${pathsPattern})\\.spec\\.ts$`,
    testNamePattern: `(?:^|[^A-Z0-9])(?:${idsPattern})(?:$|[^A-Z0-9])`,
    projects: ["gameplay"]
  };
}
