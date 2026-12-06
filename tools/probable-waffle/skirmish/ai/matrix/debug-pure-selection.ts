import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["DBG-01", "DBG-02", "DBG-03", "DBG-04", "DBG-05", "DBG-06"]);

/** Restrict debug-only selections to explicitly bound owner controls. */
export function debugPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
