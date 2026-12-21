export interface RepresentableDefinition {
  width: number;
  height: number;
  origin: { x: number; y: number };
  /**
   * Optional explicit tile offsets relative to the actor's origin tile for
   * static even-sized or non-symmetric footprints (e.g. 2x2 buildings).
   */
  tileFootprintOffsets?: readonly { readonly x: number; readonly y: number }[];
  /** Optional per-prefab override for flattened landscape (z-collapse) presentation. */
  flatView?: {
    /** Zero-height tile variant stamped over each occupied footprint tile, or "none" to opt out. */
    readonly tile: "stone" | "wood" | "wood_2" | "none";
    /** Whether to draw a centered building icon over the flattened footprint. */
    readonly showIcon?: boolean;
  };
}
