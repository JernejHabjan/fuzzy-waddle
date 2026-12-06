import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["C-01", "C-02", "C-03", "C-04", "C-05", "C-06"]);

/** Restrict Classic RTS-only selections to explicitly bound owner controls. */
export function classicPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
