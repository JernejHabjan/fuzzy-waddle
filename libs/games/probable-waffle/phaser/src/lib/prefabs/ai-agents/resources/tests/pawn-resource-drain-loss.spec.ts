import Phaser from "phaser";
import { State } from "mistreevous";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../../data/actor-component";
import { getActorSystem } from "../../../../data/actor-system";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { GathererComponent } from "../../../../entity/components/resource/gatherer-component";
import { ResourceSourceComponent } from "../../../../entity/components/resource/resource-source-component";
import { ContainerComponent } from "../../../../entity/components/building/container-component";
import { ContainableComponent } from "../../../../entity/components/building/containable-component";
import { TendableComponent } from "../../../../entity/components/tendable/tendable-component";
import { OrderData } from "../../../../ai/OrderData";
import { OrderType } from "../../../../ai/order-type";
import { PawnAiBlackboard } from "../../controller/pawn-ai-blackboard";
import { PlayerPawnAiControllerAgent } from "../../controller/player-pawn-ai-controller.agent";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/actor-system", () => ({ getActorSystem: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({ onObjectReady: jest.fn() }));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));

/** Real native cargo/source/stop owners; only indexed service membership and path selection are controlled. */
function fixture() {
  const scene = new Phaser.Scene();
  Object.assign(scene, {
    events: new Phaser.Events.EventEmitter(),
    sys: {
      isActive: () => true,
      queueDepthSort: () => undefined
    }
  });
  const worker = new Phaser.GameObjects.GameObject(scene, "worker");
  const sourceActor = new Phaser.GameObjects.GameObject(scene, "tree").setName("tree");
  const foodActor = new Phaser.GameObjects.GameObject(scene, "food").setName("food");
  const drain = new Phaser.GameObjects.GameObject(scene, "main").setName("main");
  const source = new ResourceSourceComponent(sourceActor, {
    resourceType: ResourceType.Wood,
    maximumResources: 100,
    gatheringFactor: 1,
    cooldown: 1000
  });
  const gatherer = new GathererComponent(worker, { resourceSourceGameObjectClasses: [], resourceSweepRadius: 10 });
  const food = new ResourceSourceComponent(foodActor, {
    resourceType: ResourceType.Food,
    maximumResources: 100,
    gatheringFactor: 1,
    cooldown: 1000,
    needsReturnToDrain: false
  });
  let alive = true;
  jest.mocked(getActorComponent).mockImplementation((actor, token) => {
    if (token === GathererComponent && actor === worker) return gatherer;
    if (token === ResourceSourceComponent && actor === sourceActor) return source;
    if (token === ResourceSourceComponent && actor === foodActor) return food;
    if (token === IdComponent) return { id: actor.name } as never;
    if (token === OwnerComponent) return { isSameTeamAsGameObject: () => true } as never;
    if (token === HealthComponent && actor === drain)
      return {
        get alive() {
          return alive;
        }
      } as never;
    return undefined;
  });
  jest
    .mocked(getSceneService)
    .mockImplementation((_scene, token) =>
      token === ActorIndexSystem
        ? ({
            getResourceDrainsFiltered: () => [drain],
            getActorById: (id: string) => [sourceActor, foodActor, drain].find((actor) => actor.name === id)
          } as never)
        : undefined
    );
  jest.mocked(getActorSystem).mockReturnValue(undefined);
  const board = new PawnAiBlackboard();
  board.setCurrentOrder(new OrderData(OrderType.Gather, { targetGameObject: sourceActor }));
  const agent = new PlayerPawnAiControllerAgent(worker, board);
  board.cancellationHandler = () => {
    agent.Stop("Character AI Cancellation");
  };
  gatherer.startGatheringResources(sourceActor);
  gatherer.carriedResourceAmount = 1;
  return {
    agent,
    board,
    gatherer,
    worker,
    source,
    drain,
    sourceActor,
    foodActor,
    killDrain: () => {
      alive = false;
    }
  };
}

describe("native jobs recover when a resource drop-off is lost", () => {
  beforeEach(() => jest.resetAllMocks());

  it("unloads a contained gatherer once while releasing its source assignment", () => {
    const f = fixture();
    const read = jest.mocked(getActorComponent).getMockImplementation();
    let inside = true;
    const unload = jest.fn(() => {
      inside = false;
    });
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (actor === f.sourceActor && token === ContainerComponent)
        return {
          getContainedGameObjects: () => (inside ? [f.worker] : []),
          unloadGameObject: unload
        } as never;
      if (actor === f.worker && token === ContainableComponent)
        return {
          leaveContainer: () => unload(),
          cancelAnyPendingBoardingRequest: jest.fn()
        } as never;
      return read?.(actor, token);
    });
    f.killDrain();
    f.agent.ValidateResourceDelivery();
    expect(unload).toHaveBeenCalledTimes(1);
    expect(f.gatherer.currentResourceSource).toBeNull();
  });

  it("stops gathering, releases the source slot and preserves partial cargo when the main building dies", () => {
    const f = fixture();
    expect(f.agent.ValidateResourceDelivery()).toBe(State.FAILED);
    f.killDrain(); // Still indexed and active while its death animation runs.
    expect(f.agent.ValidateResourceDelivery()).toBe(State.SUCCEEDED);
    expect(f.board.getCurrentOrder()).toBeUndefined();
    expect(f.gatherer.currentResourceSource).toBeNull();
    expect(f.source.getAssignedGatherersCount()).toBe(0);
    expect(f.gatherer.carriedResourceAmount).toBe(1);
    expect(f.gatherer.carriedResourceType).toBe(ResourceType.Wood);
  });

  it("allows an immediate-credit source to continue without a building", () => {
    const f = fixture();
    f.killDrain();
    Object.assign(f.source.resourceSourceDefinition, { needsReturnToDrain: false });
    expect(f.agent.ValidateResourceDelivery()).toBe(State.FAILED);
    expect(f.board.getCurrentOrder()?.orderType).toBe(OrderType.Gather);
  });

  it("requires a wood drain before switching to immediate-credit food", () => {
    const f = fixture();
    f.board.applyPlayerOrder(new OrderData(OrderType.Gather, { targetGameObject: f.foodActor }), false);
    f.agent.AssignNextOrderFromQueue();
    f.killDrain();
    expect(f.agent.ValidateResourceDelivery()).toBe(State.SUCCEEDED);
    expect(f.board.getCurrentOrder()).toBeUndefined();
    expect(f.gatherer.carriedResourceAmount).toBe(1);
  });

  it("resumes the requested food target after delivering wood, including after an order round trip", async () => {
    const f = fixture();
    f.board.applyPlayerOrder(new OrderData(OrderType.Gather, { targetGameObject: f.foodActor }), false);
    f.agent.AssignNextOrderFromQueue();
    jest.spyOn(f.gatherer, "getPreferredResourceDrain").mockResolvedValue(f.drain);

    expect(f.agent.NeedsGatherDropOff()).toBe(true);
    expect(await f.agent.AssignDropOffResourcesOrder()).toBe(State.SUCCEEDED);
    expect(f.board.getCurrentOrder()?.data.targetGameObject).toBe(f.drain);
    f.board.setData(JSON.parse(JSON.stringify(f.board.getData())), f.worker.scene);
    f.agent.AssignNextOrderFromQueue();
    f.gatherer.carriedResourceAmount = 0;
    f.gatherer.carriedResourceType = null;
    expect(await f.agent.AssignGatherResourcesOrder()).toBe(State.SUCCEEDED);
    expect(f.board.getCurrentOrder()?.orderType).toBe(OrderType.Gather);
    expect(f.board.getCurrentOrder()?.data.targetGameObject).toBe(f.foodActor);
    expect(f.agent.NeedsGatherDropOff()).toBe(false);
    expect(f.gatherer.startGatheringResources(f.foodActor)).toBe(true);
  });

  it("searches only for the requested resource when the source disappears during delivery", async () => {
    const f = fixture();
    f.agent.Stop("Character AI Cancellation");
    f.board.setCurrentOrder(new OrderData(OrderType.Gather, { targetGameObject: f.foodActor }));
    jest.spyOn(f.gatherer, "getPreferredResourceDrain").mockResolvedValue(f.drain);
    const search = jest.spyOn(f.gatherer, "getClosestResourceSource").mockResolvedValue(undefined);
    await f.agent.AssignDropOffResourcesOrder();
    f.foodActor.active = false;
    f.gatherer.carriedResourceAmount = 0;
    expect(await f.agent.AssignGatherResourcesOrder()).toBe(State.SUCCEEDED);
    expect(search).toHaveBeenCalledWith(ResourceType.Food);
    expect(f.board.getCurrentOrder()).toBeUndefined();
  });

  it("releases a field's tender slot if its delivery leg is cancelled", async () => {
    const f = fixture();
    const read = jest.mocked(getActorComponent).getMockImplementation();
    const unassignTender = jest.fn();
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (actor === f.foodActor && token === TendableComponent) return { unassignTender } as never;
      return read?.(actor, token);
    });
    f.board.setCurrentOrder(new OrderData(OrderType.Gather, { targetGameObject: f.foodActor }));
    jest.spyOn(f.gatherer, "getPreferredResourceDrain").mockResolvedValue(f.drain);
    await f.agent.AssignDropOffResourcesOrder();
    f.agent.Stop("Character AI Cancellation");
    expect(unassignTender).toHaveBeenCalledWith(f.worker);
  });

  it.each([OrderType.Gather, OrderType.ReturnResources])(
    "releases an unserviceable %s order after lookup",
    async (type) => {
      const f = fixture();
      f.board.setCurrentOrder(new OrderData(type, { targetGameObject: f.drain }));
      jest.spyOn(f.gatherer, "getPreferredResourceDrain").mockResolvedValue(null);
      expect(
        await (type === OrderType.Gather ? f.agent.AssignDropOffResourcesOrder() : f.agent.AcquireNewResourceDrain())
      ).toBe(State.SUCCEEDED);
      expect(f.board.getCurrentOrder()).toBeUndefined();
      expect(f.gatherer.carriedResourceAmount).toBe(1);
    }
  );

  it("does not cancel a replacement order after the old lookup returns empty", async () => {
    const f = fixture();
    let finish: ((drain: null) => void) | undefined;
    jest.spyOn(f.gatherer, "getPreferredResourceDrain").mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const pending = f.agent.AssignDropOffResourcesOrder();
    const replacement = new OrderData(OrderType.Move);
    f.board.setCurrentOrder(replacement);
    if (!finish) throw new Error("drain_lookup_missing");
    finish(null);
    expect(await pending).toBe(State.FAILED);
    expect(f.board.getCurrentOrder()).toBe(replacement);
  });
});
