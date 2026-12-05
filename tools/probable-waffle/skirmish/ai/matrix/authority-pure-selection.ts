/** Existing pure/component owners for H-06..H-10. Each ID remains independently selectable. */
const scenarioTestPaths: Readonly<Record<string, readonly string[]>> = {
  "H-06": ["ai-authority-component", "ai-command-reconciliation", "ai-command-outcome-delivery"],
  "H-07": ["ai-authority-component", "ai-command-reconciliation", "ai-command-outcome-delivery"],
  "H-08": ["ai-authority-component", "ai-command-reconciliation"],
  "H-09": ["ai-authority-component", "ai-command-reconciliation", "command-authority-policy"],
  "H-10": ["ai-authority-component", "ai-command-reconciliation", "ai-command-outcome-delivery"]
};

/** Return null for mixed or unknown selections so their existing suite routing stays intact. */
export function authorityPureSelection(rows: readonly { id: string; group: string }[]) {
  if (!rows.length || rows.some((row) => row.group !== "authority" || !scenarioTestPaths[row.id])) return null;
  const paths = rows.flatMap((row) => scenarioTestPaths[row.id] ?? []);
  const pathsPattern = [...new Set(paths)].join("|");
  return {
    testPathPattern: `(${pathsPattern})\\.spec\\.ts$`,
    // Omit testNamePattern so existing reconciliation/delivery component controls run alongside H-06..H-10 tests.
    projects: ["phaser"] as const
  };
}
