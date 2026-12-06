const coastalIds = new Set(["DOMAIN-01", "DOMAIN-02"]);

/** Select the shared coastal decision control without running the unrelated adaptation suite. */
export function accessPureSelection(rows: readonly { id: string }[]) {
  if (!rows.length || rows.some((row) => !coastalIds.has(row.id))) return null;
  return {
    testPathPattern: "ai-adaptation-manager\\.spec\\.ts$",
    testNamePattern: "DOMAIN-01/DOMAIN-02 require a valuable shoreline objective for evidence-backed naval control$",
    projects: ["gameplay"] as const
  };
}
