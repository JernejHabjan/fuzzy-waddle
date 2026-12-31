import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { OrderData } from "../../ai/OrderData";
import { OrderType } from "../../ai/order-type";
import { projectMovementOrderRoute } from "./movement-order-route";

const tile = (x: number, y: number): Vector3Simple => ({ x, y, z: 0 });
const order = (orderType: OrderType, destination?: Vector3Simple): OrderData => ({
  orderType,
  data: { targetTileLocation: destination }
});
const resolve = (entry: OrderData) => entry.data.targetTileLocation;

describe("projectMovementOrderRoute", () => {
  it("draws the applied order and chains queued attack-move and walk-then-act destinations", () => {
    const active = order(OrderType.Move, tile(9, 12));
    const attackMove = order(OrderType.Attack, tile(30, 18));
    const gather = order(OrderType.Gather, tile(48, 24));
    expect(projectMovementOrderRoute(tile(1, 2), active, [active, attackMove, gather], resolve)).toEqual([
      { from: tile(1, 2), to: tile(9, 12), kind: "move", queued: false },
      { from: tile(9, 12), to: tile(30, 18), kind: "attack", queued: true },
      { from: tile(30, 18), to: tile(48, 24), kind: "action", queued: true }
    ]);
  });

  it("skips a separately restored active queue head", () => {
    const before = tile(0, 0);
    const active = order(OrderType.Move, tile(8, 2));
    const restoredHead = structuredClone(active);
    expect(projectMovementOrderRoute(before, active, [restoredHead], resolve)).toEqual([
      { from: before, to: tile(8, 2), kind: "move", queued: false }
    ]);
  });

  it("shows a replacement order before the pawn advances the accepted queue", () => {
    const start = tile(0, 0);
    const destination = tile(3, 5);
    expect(projectMovementOrderRoute(start, undefined, [order(OrderType.Move, destination)], resolve)).toEqual([
      { from: start, to: destination, kind: "move", queued: false }
    ]);
  });

  it("breaks the chain at concealed targets and skips stationary orders", () => {
    const unknownAttack = order(OrderType.Attack);
    const knownMove = tile(9, 12);
    const knownRepair = tile(24, 13);
    expect(
      projectMovementOrderRoute(
        tile(1, 2),
        unknownAttack,
        [unknownAttack, order(OrderType.Move, knownMove), order(OrderType.Repair, knownRepair)],
        resolve
      )
    ).toEqual([{ from: knownMove, to: knownRepair, kind: "action", queued: true }]);
    expect(projectMovementOrderRoute(tile(1, 2), order(OrderType.HoldPosition), [], resolve)).toEqual([]);
  });
});
