import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { GATE_ORIENTATIONS, type GateOrientation } from "@fuzzy-waddle/probable-waffle-protocol";

const SW_NE_FOOTPRINT_OFFSETS: readonly Vector2Simple[] = [
  { x: 0, y: -1 },
  { x: 0, y: 0 },
  { x: 0, y: 1 }
];

const NW_SE_FOOTPRINT_OFFSETS: readonly Vector2Simple[] = [
  { x: -1, y: 0 },
  { x: 0, y: 0 },
  { x: 1, y: 0 }
];

const SW_NE_PILLAR_OFFSETS: readonly Vector2Simple[] = [
  { x: 0, y: -1 },
  { x: 0, y: 1 }
];

const NW_SE_PILLAR_OFFSETS: readonly Vector2Simple[] = [
  { x: -1, y: 0 },
  { x: 1, y: 0 }
];

/**
 * Cycles through the 4 canonical isometric gate orientations.
 */
export function getNextGateOrientation(current: GateOrientation): GateOrientation {
  const index = GATE_ORIENTATIONS.indexOf(current);
  return GATE_ORIENTATIONS[(index + 1) % GATE_ORIENTATIONS.length]!;
}

/**
 * Returns true when the sprite must be horizontally mirrored (`scaleX = -1`)
 * to align along the perpendicular NW-SE diagonal axis.
 */
export function isGateOrientationMirrored(orientation: GateOrientation): boolean {
  return orientation === "topRight" || orientation === "bottomLeft";
}

/**
 * Maps any of the 4 orientations back to the underlying unmirrored art variant
 * (`topLeft` or `bottomRight`).
 */
export function getGateSpriteSwingSide(orientation: GateOrientation): "topLeft" | "bottomRight" {
  return orientation === "topLeft" || orientation === "topRight" ? "topLeft" : "bottomRight";
}

/**
 * Returns the 3x1 diagonal isometric tile offsets occupied by the gate.
 */
export function getGateFootprintOffsets(orientation: GateOrientation): readonly Vector2Simple[] {
  return isGateOrientationMirrored(orientation) ? NW_SE_FOOTPRINT_OFFSETS : SW_NE_FOOTPRINT_OFFSETS;
}

/**
 * Returns the 2 outer pillar offsets that remain solid even while the center
 * doorway tile is open and passable.
 */
export function getGatePillarOffsets(orientation: GateOrientation): readonly Vector2Simple[] {
  return isGateOrientationMirrored(orientation) ? NW_SE_PILLAR_OFFSETS : SW_NE_PILLAR_OFFSETS;
}
