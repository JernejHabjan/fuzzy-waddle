import type Phaser from "phaser";
import { OrderType } from "../../../ai/order-type";
import type { PlayerActionsHandler } from "../../../player/human-controller/player-actions-handler";
import type { ActorActionSetup } from "./actor-action-setup";

export function standingOrderAction(
  orderType: OrderType.Patrol | OrderType.HoldPosition,
  handler: PlayerActionsHandler,
  actors: Phaser.GameObjects.GameObject[]
): ActorActionSetup {
  const patrol = orderType === OrderType.Patrol;
  const frame = patrol ? "action_icons/patrol.png" : "action_icons/hold-position.png";
  const origin = { x: 0.5, y: 0.5 };
  return {
    icon: { key: "gui", frame, origin },
    visible: true,
    action: () => {
      if (orderType === OrderType.Patrol) handler.startOrderCommand(orderType, actors);
      else handler.issueImmediateOrder(orderType, actors);
    },
    tooltipInfo: {
      title: patrol ? "Patrol" : "Hold Position",
      description: patrol
        ? "Patrol between here and the clicked tile. Engage nearby enemies, then resume the route."
        : "Stay here and attack enemies within range.",
      iconKey: "gui",
      iconFrame: frame,
      iconOrigin: origin
    },
    shortcut: patrol ? "p" : "h"
  };
}
