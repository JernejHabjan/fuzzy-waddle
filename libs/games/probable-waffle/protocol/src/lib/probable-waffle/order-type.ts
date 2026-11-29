export enum OrderType {
  Attack = "Attack",
  Build = "Build",
  Gather = "Gather",
  Move = "Move",
  ReturnResources = "ReturnResources",
  Stop = "Stop",
  Repair = "Repair",
  Heal = "Heal",
  EnterContainer = "EnterContainer",
  /** Repeat a route between the unit’s start tile and the instructed ground tile. */
  Patrol = "Patrol",
  /** Remain stationary while continuing to attack valid targets in weapon range. */
  HoldPosition = "HoldPosition"
}

export const OrderLabelToTypeMap: Record<string, OrderType> = {
  attack: OrderType.Attack,
  build: OrderType.Build,
  gather: OrderType.Gather,
  move: OrderType.Move,
  returnResources: OrderType.ReturnResources,
  stop: OrderType.Stop,
  repair: OrderType.Repair,
  heal: OrderType.Heal,
  enterContainer: OrderType.EnterContainer,
  patrol: OrderType.Patrol,
  holdPosition: OrderType.HoldPosition
};

export const AllOrderTypes = Object.values(OrderType);
