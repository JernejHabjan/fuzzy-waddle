import { selectBoundPureCases } from "./bound-pure-selection.ts";

const groups = new Set([
  "access", "scouting", "placement", "fortification", "transport", "combat", "strategy", "lifecycle",
  "debug", "classic-rts"
]);

/** Keep cross-category selections on their manifest-bound files and titles. */
export function mixedFocusedPureSelection(rows, cases) {
  if (rows.length < 2 || rows.some((row) => !groups.has(row.group))) return null;
  if (new Set(rows.map((row) => row.group)).size < 2) return null;
  return selectBoundPureCases(rows, cases);
}
