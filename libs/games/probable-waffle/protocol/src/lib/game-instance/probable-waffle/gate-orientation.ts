/**
 * Canonical isometric orientations for a rotatable 3x1 gate.
 *
 * `topLeft` and `bottomRight` lie along the SW-NE isometric axis (tileY axis)
 * with doors opening toward NW or SE respectively. `topRight` and `bottomLeft`
 * horizontally mirror those sprites to lie along the NW-SE axis (tileX axis)
 * with doors opening toward NE or SW.
 */
export type GateOrientation = "topLeft" | "bottomRight" | "topRight" | "bottomLeft";

export const GATE_ORIENTATIONS: readonly GateOrientation[] = ["topLeft", "bottomRight", "topRight", "bottomLeft"];
