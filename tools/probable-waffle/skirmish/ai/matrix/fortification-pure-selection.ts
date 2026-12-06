import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["WALL-01", "WALL-02", "WALL-03", "WALL-04", "WALL-05", "H-27", "H-28"]);

/** Restrict fortification-only selections to explicitly bound owner controls. */
export function fortificationPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
