import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["PLACE-01", "PLACE-02", "PLACE-03", "EXP-01", "EXP-02"]);

/** Select only the owner controls recorded for the requested placement IDs. */
export function placementPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
