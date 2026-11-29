import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

const DASH_LENGTH = 10;
const GAP_LENGTH = 5;

/** Continue the dash pattern through corners without connecting across gaps. */
export function drawDashedPath(
  graphics: Pick<Phaser.GameObjects.Graphics, "beginPath" | "moveTo" | "lineTo" | "strokePath">,
  points: readonly Vector2Simple[]
): void {
  let drawing = true;
  let remaining = DASH_LENGTH;
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1];
    const end = points[index];
    if (!start || !end) continue;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    for (let offset = 0; offset < length; ) {
      const segmentLength = Math.min(remaining, length - offset);
      const next = offset + segmentLength;
      if (drawing) {
        graphics.beginPath();
        graphics.moveTo(start.x + (dx * offset) / length, start.y + (dy * offset) / length);
        graphics.lineTo(start.x + (dx * next) / length, start.y + (dy * next) / length);
        graphics.strokePath();
      }
      offset = next;
      remaining -= segmentLength;
      if (remaining <= Number.EPSILON) {
        drawing = !drawing;
        remaining = drawing ? DASH_LENGTH : GAP_LENGTH;
      }
    }
  }
}
