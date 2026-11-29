import { OrderType } from "../../ai/order-type";
import { PlayerActionsHandler } from "./player-actions-handler";

describe("standing order keyboard shortcuts", () => {
  it.each([
    ["KeyH", OrderType.HoldPosition],
    ["KeyJ", OrderType.Heal]
  ])("routes %s to the matching order", (code, order) => {
    const actors = [{}];
    const handler = Object.create(PlayerActionsHandler.prototype) as {
      onKeyDown(event: KeyboardEvent): void;
      issueImmediateOrder: jest.Mock;
      startOrderCommand: jest.Mock;
    };
    Object.assign(handler, {
      scene: {
        isSpectator: false,
        baseGameData: { gameInstance: { gameInstanceMetadata: { isReplay: () => false } } }
      },
      currentSelectedActors: actors,
      HOTKEYS: [],
      issueImmediateOrder: jest.fn(),
      startOrderCommand: jest.fn()
    });
    const event = { code, preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    if (order === OrderType.HoldPosition) expect(handler.issueImmediateOrder).toHaveBeenCalledWith(order, actors);
    else expect(handler.startOrderCommand).toHaveBeenCalledWith(order, actors);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});
