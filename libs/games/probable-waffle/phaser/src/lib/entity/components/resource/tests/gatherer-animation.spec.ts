import Phaser from "phaser";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { GathererComponent } from "../gatherer-component";
import { ResourceSourceComponent } from "../resource-source-component";
import { AnimationActorComponent } from "../../animation/animation-actor-component";
import { ActorTranslateComponent } from "../../movement/actor-translate-component";
import { getActorComponent } from "../../../../data/actor-component";
import { onObjectReady } from "../../../../data/game-object-helper";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { OrderType } from "../../../../ai/order-type";

jest.mock("../../../../data/actor-component", () => ({
  getActorComponent: jest.fn()
}));

jest.mock("../../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn((_obj: unknown, cb: () => void, scope: unknown) => {
    cb.call(scope);
  }),
  getGameObjectVisibility: jest.fn(() => ({ visible: false }))
}));

jest.mock("../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn(() => undefined)
}));

describe("GathererComponent gather animation (#1018)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (onObjectReady as jest.Mock).mockImplementation((_obj: unknown, cb: () => void, scope: unknown) => {
      cb.call(scope);
    });
  });

  it("loops the gather animation without returning to idle when starting and executing gathering", async () => {
    const playOrderAnimation = jest.fn();
    const turnTowardsGameObject = jest.fn();

    const worker = {
      name: "worker",
      scene: {},
      once: jest.fn()
    } as unknown as Phaser.GameObjects.GameObject;

    const tree = { name: "tree" } as unknown as Phaser.GameObjects.GameObject;
    const resourceSource = {
      getResourceType: jest.fn(() => ResourceType.Wood),
      getMaximumResources: jest.fn(() => 100),
      canAcceptGatherer: jest.fn(() => true),
      assignGatherer: jest.fn(),
      unassignGatherer: jest.fn(),
      mustGathererEnter: jest.fn(() => false),
      extractResources: jest.fn().mockResolvedValue(1),
      resourceSourceDefinition: { needsReturnToDrain: true }
    };

    (getActorComponent as jest.Mock).mockImplementation((obj: unknown, token: unknown) => {
      if (obj === worker && token === AnimationActorComponent) return { playOrderAnimation };
      if (obj === worker && token === ActorTranslateComponent) return { turnTowardsGameObject };
      if (obj === tree && token === ResourceSourceComponent) return resourceSource;
      return undefined;
    });
    (getSceneService as jest.Mock).mockReturnValue(undefined);

    const gatherer = new GathererComponent(worker, { resourceSweepRadius: 10 });
    expect(gatherer.startGatheringResources(tree)).toBe(true);
    expect(turnTowardsGameObject).toHaveBeenCalledWith(tree);
    expect(playOrderAnimation).toHaveBeenCalledWith(OrderType.Gather, {
      repeat: -1,
      returnToIdle: false
    });

    playOrderAnimation.mockClear();
    await gatherer.gatherResources(tree);
    expect(playOrderAnimation).toHaveBeenCalledWith(OrderType.Gather, {
      repeat: -1,
      returnToIdle: false
    });
  });
});
