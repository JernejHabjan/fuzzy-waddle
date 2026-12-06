import { selectBoundPureCases } from "./bound-pure-selection.ts";

const ids = new Set(["RAID-01", "RAID-02", "RAID-03", "FIGHT-01", "FIGHT-02", "FIGHT-03", "FIGHT-04",
  "FIGHT-05", "H-23", "H-24", "H-25", "H-26"]);

/** Restrict Combat-only selections to explicitly bound owner controls. */
export function combatPureSelection(rows, cases) {
  if (!rows.length || rows.some((row) => !ids.has(row.id))) return null;
  return selectBoundPureCases(rows, cases);
}
