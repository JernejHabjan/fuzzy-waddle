/** Filters for effects that select actors. Omit domains to allow any movement domain. */
export interface SpellTargetFilter {
  allies: boolean;
  enemies: boolean;
  self: boolean;
  domains?: readonly ("land" | "water" | "air")[];
}

/** Distances use logical tiles. Self casts address the caster, and teleport addresses its destination. */
export type SpellTargeting =
  | { mode: "unit"; range: number; filter: SpellTargetFilter }
  | { mode: "point"; range: number; filter?: SpellTargetFilter }
  | { mode: "circle"; range: number; radius: number; filter: SpellTargetFilter }
  | { mode: "line"; length: number; width: number; filter: SpellTargetFilter }
  | { mode: "cone"; length: number; angleDegrees: number; filter: SpellTargetFilter }
  | { mode: "self"; radius?: number; filter?: SpellTargetFilter }
  | { mode: "teleport"; range: number; arrivalAnimation?: string };
