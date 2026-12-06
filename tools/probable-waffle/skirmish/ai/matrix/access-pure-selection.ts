import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["DOMAIN-01", "DOMAIN-02", "DOMAIN-03", "DOMAIN-04", "DOMAIN-05", "DOMAIN-06", "H-19", "H-20", "H-21"]);

/** Restrict Access-only selections to their explicit owner controls. */
export function accessPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
