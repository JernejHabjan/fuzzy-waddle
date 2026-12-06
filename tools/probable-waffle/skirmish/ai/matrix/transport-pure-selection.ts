import { selectBoundPureCases } from "./bound-pure-selection.ts";

/** Keep the content-gated island handoff selectable as an owner contract. */
export function transportPureSelection(rows, cases) {
  if (rows.length !== 1 || rows[0].id !== "H-29") return null;
  return selectBoundPureCases(rows, cases);
}
