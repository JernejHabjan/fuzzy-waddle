import Phaser from "phaser";
import { ActorDataKey } from "../../../data/actor-data";
import { getCurrentPlayerNumber } from "../../../data/scene-data";
import { OrderData } from "../../../ai/OrderData";
import { OrderType } from "../../../ai/order-type";
import { OwnerComponent } from "../../components/owner-component";
import { MovementPresentation } from "../movement-presentation";
import type { MovementRuntime } from "../movement-runtime";

jest.mock("../../../data/scene-data", () => ({
  getCurrentPlayerNumber: jest.fn()
}));

describe("MovementPresentation.playOrderSound", () => {
  const createPresentation = (owner: number | undefined, currentPlayerNumber: number | undefined) => {
    jest.mocked(getCurrentPlayerNumber).mockReturnValue(currentPlayerNumber);
    const playOrderSound = jest.fn();
    const components = new Map<unknown, unknown>();
    if (owner !== undefined) {
      components.set(OwnerComponent, { getOwner: () => owner });
    }
    const gameObject = {
      scene: {},
      getData: (key: string) => (key === ActorDataKey ? { components } : undefined)
    } as unknown as Phaser.GameObjects.GameObject;
    const runtime = {
      gameObject,
      audioActorComponent: { playOrderSound }
    } as unknown as MovementRuntime;

    return { presentation: new MovementPresentation(runtime), playOrderSound };
  };

  it("plays order sounds for actors owned by the local player", () => {
    const { presentation, playOrderSound } = createPresentation(1, 1);
    const order = new OrderData(OrderType.Move);

    presentation.playOrderSound(order);

    expect(playOrderSound).toHaveBeenCalledWith(order);
  });

  it("silences order sounds for AI or remote players' actors", () => {
    const { presentation, playOrderSound } = createPresentation(2, 1);

    presentation.playOrderSound(new OrderData(OrderType.Move));

    expect(playOrderSound).not.toHaveBeenCalled();
  });
});
