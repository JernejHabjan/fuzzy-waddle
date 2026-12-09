export interface RepresentableDefinition {
  width: number;
  height: number;
  origin: { x: number; y: number };
  /** Optional per-prefab override for flattened landscape (z-collapse) presentation. */
  flatView?: {
    /** Zero-height tile variant stamped over each occupied footprint tile, or "none" to opt out. */
    readonly tile: "stone" | "wood" | "wood_2" | "none";
    /** Whether to draw a centered building icon over the flattened footprint. */
    readonly showIcon?: boolean;
  };
}
