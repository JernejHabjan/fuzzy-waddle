import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["SCOUT-01", "SCOUT-02", "SCOUT-03", "SCOUT-04", "SCOUT-05", "H-22"]);

/** Restrict Scouting-only selections to their explicit owner controls. */
export function scoutingPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
