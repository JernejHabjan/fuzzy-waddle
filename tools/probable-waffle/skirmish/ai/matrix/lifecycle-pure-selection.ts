import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["H-30", "H-31", "H-32"]);

/** Restrict lifecycle-only selections to explicitly bound owner controls. */
export function lifecyclePureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
