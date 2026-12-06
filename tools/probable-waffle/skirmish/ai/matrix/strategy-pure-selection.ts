import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(Array.from({ length: 13 }, (_, index) => `STRAT-${String(index + 1).padStart(2, "0")}`));

/** Restrict Strategy-only selections to explicitly bound owner controls. */
export function strategyPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
