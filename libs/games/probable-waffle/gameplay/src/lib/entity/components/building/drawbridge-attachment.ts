import type { ActorId, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { DrawbridgeSide, GateOrientation, GateState } from "@fuzzy-waddle/probable-waffle-protocol";
import { isGateOrientationMirrored } from "./gate-footprint";

export interface DrawbridgeSideSlot {
  readonly side: DrawbridgeSide;
  readonly tile: Vector2Simple;
  readonly mirrored: boolean;
  readonly orientation: GateOrientation;
}

export interface DrawbridgeCandidateGate {
  readonly actorId: ActorId;
  readonly centerTile: Vector2Simple;
  readonly orientation: GateOrientation;
  readonly hasAttachedDrawbridge: boolean;
}

export interface DrawbridgeSnapTarget {
  readonly gateActorId: ActorId;
  readonly slot: DrawbridgeSideSlot;
  readonly distanceSq: number;
}

/**
 * Returns the 2 valid 1x1 doorway-adjacent slots (front and back) where a
 * drawbridge may attach to a gate centered at `gateCenterTile`.
 *
 * Isometric axis alignment matches `gate-footprint.ts`:
 * - Unmirrored (`topLeft` / `bottomRight`, pillars at `(0,-1)` and `(0,1)`):
 *   front = `(+1, 0)`, back = `(-1, 0)`
 * - Mirrored (`topRight` / `bottomLeft`, pillars at `(-1,0)` and `(1,0)`):
 *   front = `(0, +1)`, back = `(0, -1)`
 */
export function getDrawbridgeSideSlots(
  gateCenterTile: Vector2Simple,
  orientation: GateOrientation
): readonly [DrawbridgeSideSlot, DrawbridgeSideSlot] {
  const mirrored = isGateOrientationMirrored(orientation);
  const frontOffset: Vector2Simple = mirrored ? { x: 0, y: 1 } : { x: 1, y: 0 };
  const backOffset: Vector2Simple = mirrored ? { x: 0, y: -1 } : { x: -1, y: 0 };

  return [
    {
      side: "front",
      tile: { x: gateCenterTile.x + frontOffset.x, y: gateCenterTile.y + frontOffset.y },
      mirrored,
      orientation
    },
    {
      side: "back",
      tile: { x: gateCenterTile.x + backOffset.x, y: gateCenterTile.y + backOffset.y },
      mirrored,
      orientation
    }
  ];
}

/**
 * Returns the matching drawbridge side slot if `tile` sits directly on either
 * valid side of a gate centered at `gateCenterTile`, or `undefined` otherwise.
 */
export function findDrawbridgeSlotAtTile(
  gateCenterTile: Vector2Simple,
  orientation: GateOrientation,
  tile: Vector2Simple
): DrawbridgeSideSlot | undefined {
  const slots = getDrawbridgeSideSlots(gateCenterTile, orientation);
  return slots.find((slot) => slot.tile.x === tile.x && slot.tile.y === tile.y);
}

/**
 * Finds the nearest available drawbridge attachment slot on an eligible gate
 * within `maxSnapRadiusTiles` of `pointerTile`.
 */
export function resolveDrawbridgeSnapTarget(
  pointerTile: Vector2Simple,
  candidateGates: readonly DrawbridgeCandidateGate[],
  maxSnapRadiusTiles: number
): DrawbridgeSnapTarget | undefined {
  const maxDistanceSq = maxSnapRadiusTiles * maxSnapRadiusTiles;
  let best: DrawbridgeSnapTarget | undefined;

  for (const gate of candidateGates) {
    if (gate.hasAttachedDrawbridge) continue;

    for (const slot of getDrawbridgeSideSlots(gate.centerTile, gate.orientation)) {
      const dx = slot.tile.x - pointerTile.x;
      const dy = slot.tile.y - pointerTile.y;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq > maxDistanceSq) continue;

      if (!best || distanceSq < best.distanceSq) {
        best = {
          gateActorId: gate.actorId,
          slot,
          distanceSq
        };
      }
    }
  }

  return best;
}

/**
 * Maps gate state and normalized close progress [0..1] to the 5 drawbridge
 * animation frames (`1` = fully lowered deck, `5` = fully raised).
 */
export function resolveDrawbridgeFrameIndex(
  gateState: GateState,
  transitionProgress: number
): 1 | 2 | 3 | 4 | 5 {
  if (gateState === "open") return 1;
  if (gateState === "closed") return 5;
  const clamped = Math.max(0, Math.min(1, transitionProgress));
  const frame = Math.min(5, Math.max(1, 1 + Math.round(clamped * 4)));
  return frame as 1 | 2 | 3 | 4 | 5;
}
