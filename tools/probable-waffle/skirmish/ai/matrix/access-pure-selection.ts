const coastalIds = new Set(["DOMAIN-01", "DOMAIN-02"]);

/** Select only the decision controls bound to the requested coastal and air IDs. */
export function accessPureSelection(rows: readonly { id: string }[]) {
  if (!rows.length || rows.some((row) => !coastalIds.has(row.id) && row.id !== "DOMAIN-05")) return null;
  const patterns: string[] = [];
  if (rows.some((row) => coastalIds.has(row.id))) {
    patterns.push("DOMAIN-01/(?:DOMAIN-02 require a valuable shoreline objective for evidence-backed naval control" +
      "|02 and D-05 fall back from an unsupported saved naval personality without rerolling a supported one)$");
  }
  if (rows.some((row) => row.id === "DOMAIN-05")) {
    patterns.push("DOMAIN-05: (?:produces one air unit for a confirmed exposed valuable objective" +
      "|suppresses air demand for an irrelevant target or one covered by observed anti-air)$");
  }
  return {
    testPathPattern: "ai-adaptation-manager\\.spec\\.ts$",
    testNamePattern: patterns.join("|"),
    projects: ["gameplay"] as const
  };
}
