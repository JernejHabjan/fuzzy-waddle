import type { Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { OrderData } from "../../ai/OrderData";
import { OrderType } from "../../ai/order-type";

export interface MovementOrderSegment {
  from: Vector2Simple;
  to: Vector2Simple;
  kind: "move" | "attack" | "action";
  queued: boolean;
}

function isSameTile(a?: Vector3Simple, b?: Vector3Simple): boolean {
  return a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.z === b.z);
}

function isActiveQueueHead(current: OrderData, head: OrderData): boolean {
  if (current === head) return true;
  if (current.orderType !== head.orderType) return false;

  // Snapshot restore reconstructs the active order and its queue entry separately.
  const currentId = current.data.commandContext?.execution.commandId;
  const headId = head.data.commandContext?.execution.commandId;
  if (currentId || headId) return currentId === headId;

  return (
    current.data.targetGameObject === head.data.targetGameObject &&
    current.data.targetGameObjectId === head.data.targetGameObjectId &&
    isSameTile(current.data.targetTileLocation, head.data.targetTileLocation)
  );
}

function lineKind(order: OrderData): MovementOrderSegment["kind"] | undefined {
  switch (order.orderType) {
    case OrderType.Stop:
    case OrderType.HoldPosition:
      return undefined;
    case OrderType.Move:
    case OrderType.Patrol:
      return "move";
    case OrderType.Attack:
      return "attack";
    default:
      return "action";
  }
}

/** Projects ordered destinations. An unavailable target breaks the visual chain without disclosing its position. */
export function projectMovementOrderRoute(
  start: Vector2Simple,
  active: OrderData | undefined,
  queue: readonly OrderData[],
  resolveDestination: (order: OrderData) => Vector2Simple | undefined
): MovementOrderSegment[] {
  const head = queue[0];
  const pending = active && head && isActiveQueueHead(active, head) ? queue.slice(1) : queue;
  const orders = active ? [active, ...pending] : pending;
  const segments: MovementOrderSegment[] = [];
  let from: Vector2Simple | undefined = start;

  for (const [index, order] of orders.entries()) {
    const kind = lineKind(order);
    if (!kind) continue;
    const to = resolveDestination(order);
    if (from && to && Math.hypot(to.x - from.x, to.y - from.y) >= 1) {
      segments.push({ from, to, kind, queued: index > 0 });
    }
    from = to;
  }

  return segments;
}
