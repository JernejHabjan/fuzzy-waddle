import type Phaser from "phaser";
import { Subject } from "rxjs";
import { OrderType } from "../../ai/order-type";
import { getActorComponent } from "../../data/actor-component";
import { getGameObjectRenderedTransform, getGameObjectVisibility } from "../../data/game-object-helper";
import { getCurrentPlayerNumber, getPlayer, isSnapshotApplyInProgress } from "../../data/scene-data";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { NavigationService } from "../../world/services/navigation.service";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { MovementOrderLinesController } from "./movement-order-lines.controller";

jest.mock("../../data/scene-data");
jest.mock("../../data/actor-component");
jest.mock("../../data/game-object-helper");
jest.mock("../../world/services/scene-component-helpers");

const local = 1;
const enemy = 2;

describe("MovementOrderLinesController", () => {
  let selected: string[];
  let observer = false;
  let restoring = false;
  let events: Map<string, () => void>;
  let scene: Phaser.Scene;
  let graphics: {
    clear: jest.Mock;
    setVisible: jest.Mock;
    setName: jest.Mock;
    setDepth: jest.Mock;
    lineBetween: jest.Mock;
    lineStyle: jest.Mock;
    fillStyle: jest.Mock;
    fillCircle: jest.Mock;
    destroy: jest.Mock;
  };

  function actor(id: string, owner: number, position: { x: number; y: number }) {
    const orders = [
      { orderType: OrderType.Move, data: { targetTileLocation: { x: 50, y: 80, z: 0 } } },
      { orderType: OrderType.Attack, data: { targetTileLocation: { x: 90, y: 80, z: 0 } } }
    ];
    return {
      scene,
      active: true,
      visible: true,
      position,
      id,
      components: {
        OwnerComponent: { getOwner: () => owner },
        IdComponent: { id },
        PawnAiController: {
          blackboard: {
            getCurrentOrder: () => orders[0],
            getQueuedOrders: () => orders,
            anyOrderInQueue: () => orders.length > 0
          }
        }
      },
      orders
    };
  }

  beforeEach(() => {
    selected = [];
    observer = false;
    restoring = false;
    events = new Map();
    graphics = {
      clear: jest.fn().mockReturnThis(),
      setVisible: jest.fn().mockReturnThis(),
      setName: jest.fn().mockReturnThis(),
      setDepth: jest.fn().mockReturnThis(),
      lineBetween: jest.fn().mockReturnThis(),
      lineStyle: jest.fn().mockReturnThis(),
      fillStyle: jest.fn().mockReturnThis(),
      fillCircle: jest.fn().mockReturnThis(),
      destroy: jest.fn()
    };
    scene = {
      cameras: { main: { zoom: 1 } },
      events: {
        on: (event: string, cb: () => void, ctx: object) => events.set(event, cb.bind(ctx)),
        once: (event: string, cb: () => void, ctx: object) => events.set(event, cb.bind(ctx)),
        off: (event: string) => events.delete(event)
      },
      add: { graphics: jest.fn(() => graphics) }
    } as unknown as Phaser.Scene;

    jest
      .mocked(getActorComponent)
      .mockImplementation(
        (object, clazz) => (object as unknown as { components: Record<string, never> })?.components?.[clazz.name]
      );
    jest
      .mocked(getGameObjectRenderedTransform)
      .mockImplementation((object) => (object as never as { position: never }).position);
    jest.mocked(getGameObjectVisibility).mockImplementation((object) => object as never);
    jest.mocked(getCurrentPlayerNumber).mockImplementation(() => (observer ? undefined : local));
    jest.mocked(getPlayer).mockReturnValue({ getSelection: () => selected } as never);
    jest.mocked(isSnapshotApplyInProgress).mockImplementation(() => restoring);
  });

  it("batches shared route legs privately and hides them on deselection, restore, observation, and shutdown", () => {
    const owned = actor("local", local, { x: 15, y: 18 });
    const another = actor("another", local, { x: 25, y: 24 });
    const opponent = actor("enemy", enemy, { x: 999, y: 999 });
    const actors = [owned, another, opponent];
    const getActorsByIds = jest.fn((ids: string[]) => actors.filter((candidate) => ids.includes(candidate.id)));
    const actorRegistered = new Subject();
    const actorUnregistered = new Subject();
    const index = { getActorsByIds, actorRegistered, actorUnregistered };
    jest.mocked(getSceneService).mockImplementation((_scene, service) => {
      if (service === NavigationService) return { getTileWorldCenter: (tile: object) => tile } as never;
      if (service === ActorIndexSystem) return index as never;
      return undefined;
    });
    new MovementOrderLinesController(scene);
    selected = actors.map(({ id }) => id);

    events.get("postupdate")?.();
    expect(graphics.lineBetween.mock.calls.some(([x, y]) => x === 15 && y === 18)).toBe(true);
    expect(graphics.lineBetween.mock.calls.some(([x, y]) => x === 25 && y === 24)).toBe(true);
    expect(graphics.lineBetween.mock.calls.some(([x]) => x === 999)).toBe(false);
    // Active movement orders are drawn as dashed segments rather than one full-length solid line.
    expect(graphics.lineBetween.mock.calls.some(([x1, y1, x2, y2]) => x1 === 15 && y1 === 18 && x2 === 50 && y2 === 80)).toBe(
      false
    );
    expect(graphics.fillCircle).toHaveBeenCalledTimes(1);
    events.get("postupdate")?.();
    expect(getActorsByIds).toHaveBeenCalledTimes(1);
    expect(graphics.fillCircle).toHaveBeenCalledTimes(1);

    // Clearing or replacing a queue is visible even if selection does not change.
    owned.orders.splice(0);
    another.orders.splice(0);
    events.get("postupdate")?.();
    expect(graphics.setVisible).toHaveBeenLastCalledWith(false);

    owned.orders.push({ orderType: OrderType.Move, data: { targetTileLocation: { x: 60, y: 80, z: 0 } } });
    events.get("postupdate")?.();
    expect(graphics.lineBetween.mock.calls.some(([x, y]) => x === 15 && y === 18)).toBe(true);
    const lastDash = graphics.lineBetween.mock.calls.at(-1);
    expect(lastDash?.[2]).toBeLessThanOrEqual(60);
    expect(lastDash?.[3]).toBeLessThanOrEqual(80);

    selected.length = 0;
    events.get("postupdate")?.();
    expect(graphics.setVisible).toHaveBeenLastCalledWith(false);
    selected.push(owned.id);
    events.get("postupdate")?.();
    expect(graphics.setVisible).toHaveBeenLastCalledWith(true);

    restoring = true;
    events.get("postupdate")?.();
    expect(graphics.setVisible).toHaveBeenLastCalledWith(false);
    restoring = false;
    events.get("postupdate")?.();
    expect(graphics.setVisible).toHaveBeenLastCalledWith(true);
    observer = true;
    events.get("postupdate")?.();
    expect(graphics.setVisible).toHaveBeenLastCalledWith(false);

    events.get("shutdown")?.();
    expect(events.has("postupdate")).toBe(false);
    expect(actorRegistered.observed).toBe(false);
    expect(actorUnregistered.observed).toBe(false);
    expect(graphics.destroy).toHaveBeenCalledTimes(1);
  });
});
