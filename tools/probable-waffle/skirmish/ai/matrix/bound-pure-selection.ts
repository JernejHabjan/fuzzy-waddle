/** Select each bound control by its exact file and title. */
export function selectBoundPureCases(rows, cases) {
  const selectedIds = rows.map((row) => row.id);
  const caseIds = cases.map((entry) => entry.scenarioId);
  if (cases.length !== rows.length || new Set(selectedIds).size !== selectedIds.length ||
      new Set(caseIds).size !== caseIds.length || caseIds.some((id) => !selectedIds.includes(id))) {
    throw new Error("focused_pure_selection_cannot_expand_unbound_scenarios");
  }
  const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tests = cases.flatMap((entry) => entry.tests);
  const files = [...new Set<string>(tests.map((entry) => entry.file))];
  const projects = ["gameplay", "phaser"].filter((project) =>
    files.some((file) => file.startsWith(`libs/games/probable-waffle/${project}/`))
  );
  return {
    testPathPattern: `(${files.map((file) => escape(file)).join("|")})$`,
    testNamePattern: tests.map((entry) => `(?:^| )${escape(entry.title)}$`).join("|"),
    projects: projects.length ? projects : ["gameplay"],
    fileSelections: files.map((file) => ({
      project: file.startsWith("libs/games/probable-waffle/phaser/") ? "phaser" : "gameplay",
      testPathPattern: `${escape(file)}$`,
      testNamePattern: tests.filter((entry) => entry.file === file)
        .map((entry) => `(?:^| )${escape(entry.title)}$`).join("|")
    }))
  };
}
