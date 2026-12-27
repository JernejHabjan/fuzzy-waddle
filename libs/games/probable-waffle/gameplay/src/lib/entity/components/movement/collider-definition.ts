export interface ColliderDefinition {
  enabled: boolean;
  colliderFactorReduction?: number;
  /**
   * Optional explicit tile offsets (relative to `logicalTileUnderOrigin`) blocked
   * by this collider instead of its full bounding-box footprint.
   */
  blockingTileOffsets?: readonly { readonly x: number; readonly y: number }[];
}
