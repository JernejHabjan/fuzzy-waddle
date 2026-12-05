const ids = new Set(["H-01", "H-02", "H-03", "H-04", "H-05", "H-11", "H-12"]);

/** Use the manifest's exact proof bindings, including controls whose titles do not contain the ID. */
export function recoveryReservationsPureSelection(rows, cases) {
  if (!rows.some((row) => ids.has(row.id))) return null;
  const selectedIds = rows.map((row) => row.id);
  const caseIds = cases.map((entry) => entry.scenarioId);
  if (
    rows.some((row) => !ids.has(row.id)) ||
    cases.length !== rows.length ||
    new Set(selectedIds).size !== selectedIds.length ||
    new Set(caseIds).size !== caseIds.length ||
    caseIds.some((id) => !selectedIds.includes(id))
  ) {
    throw new Error("focused_pure_selection_cannot_expand_mixed_or_unbound_scenarios");
  }
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tests = cases.flatMap((entry) => entry.tests);
  const paths = [...new Set<string>(tests.map((entry) => escape(entry.file.slice(0, -8))))];
  const projects = ["gameplay", "phaser"].filter((project) =>
    tests.some((entry) => entry.file.startsWith(`libs/games/probable-waffle/${project}/`))
  );
  const files = [...new Set<string>(tests.map((entry) => entry.file))];
  return {
    testPathPattern: `(${paths.join("|")})\\.spec\\.ts$`,
    testNamePattern: tests.map((entry) => `(?:^| )${escape(entry.title)}$`).join("|"),
    projects: projects.length ? projects : ["gameplay"],
    // Keep file/title pairs together: independent ORs otherwise run an unrelated same-named test in another file.
    fileSelections: files.map((file) => ({
      project: file.startsWith("libs/games/probable-waffle/phaser/") ? "phaser" : "gameplay",
      testPathPattern: `${escape(file)}$`,
      testNamePattern: tests.filter((entry) => entry.file === file)
        .map((entry) => `(?:^| )${escape(entry.title)}$`).join("|")
    }))
  };
}
