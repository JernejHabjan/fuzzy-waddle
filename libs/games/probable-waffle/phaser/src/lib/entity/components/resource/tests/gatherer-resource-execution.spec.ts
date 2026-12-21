import type Phaser from "phaser";
import { Subject } from "rxjs";
import { FactionType, ObjectNames, OrderType, ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { AiAdaptationManager } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/adaptation/ai-adaptation-manager";
import { buildAiAccessGraph } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/access/ai-access-graph";
import { createAiBrainState } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/state/create-ai-brain-state";
import { createAiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-profile-defaults";
import { createAiTestObservation, createAiTestOwnedActor } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";
import type { AiCapabilityCatalog } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/observation/ai-capability-catalog";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { tree1Definition } from "../../../../prefabs/outside/foliage/trees/resources/tree1.definition";
import { tivaraDockDefinition } from "../../../../prefabs/buildings/tivara/TivaraDock/tivara-dock.definition";
import { vikingBoatDefinition } from "../../../../prefabs/characters/shared/VikingBoat/viking_boat.definition";
import { commonBoatDefinition } from "../../../../prefabs/characters/shared/CommonBoat/common_boat.definition";
import { PawnAiBlackboard } from "../../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { OrderData } from "../../../../ai/OrderData";
import { getActorComponent } from "../../../../data/actor-component";
import { ResourceSourceComponent } from "../resource-source-component";
import { ResourceDrainComponent } from "../resource-drain-component";
import { GathererComponent } from "../gatherer-component";
import { GathererResourceExecution } from "../gatherer-resource-execution";
import { OwnerComponent } from "../../owner-component";
import { emitResource, getPlayer } from "../../../../data/scene-data";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/scene-data", () => ({ emitResource: jest.fn(), getPlayer: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn(),
  getGameObjectVisibility: jest.fn(),
  getGameObjectLogicalTransform: jest.fn(),
  isSceneActive: () => false
}));

function fixture() {
  const actor = { scene: {} } as Phaser.GameObjects.GameObject,
    target = {} as Phaser.GameObjects.GameObject;
  const state = {
    carriedResourceType: ResourceType.Wood,
    carriedResourceAmount: 1,
    remainingCooldown: 0,
    currentResourceSource: target,
    simulationTickService: { currentTick: 7 },
    onResourceGathered: new Subject(),
    onResourcesReturned: new Subject()
  } as unknown as GathererComponent;
  const callbacks = {
    setCarriedResourceAmount: jest.fn((amount: number) => {
      state.carriedResourceAmount = amount;
      if (amount <= 0) state.carriedResourceType = null;
    }),
    playGatherSound: jest.fn(),
    playGatherAnimation: jest.fn(),
    leaveCurrentResourceSource: jest.fn()
  };
  const execution = new GathererResourceExecution(
    actor,
    state,
    () => ({
      resourceType: ResourceType.Wood,
      capacity: 3,
      amountPerGathering: 1,
      cooldown: 1000,
      range: 1,
      needsReturnToDrain: true
    }),
    callbacks
  );
  return { actor, target, state, callbacks, execution };
}

describe("native gatherer execution ownership", () => {
  it("DOMAIN-01 keeps an existing land gathering duty active while irrelevant water produces no fleet", async () => {
    const graph = buildAiAccessGraph({ generation: 1, staticRevision: 1, dynamicRevision: 1, threatRevision: 0,
      builtTick: 0, continuationCursor: 0, includeAirRegion: true, cells: [
        { x: 0, y: 0, ground: true, water: false, elevation: 0, groundNeighborKeys: [], knowledge: "known_static", clearance: 2 },
        { x: 1, y: 0, ground: false, water: true, elevation: 0, groundNeighborKeys: [], knowledge: "known_static", clearance: 2 }
      ] });
    const node = graph.groundNodeByTileKey.get("0,0");
    if (!node) throw new Error("domain01_shoreline_missing");
    const entry = (sourceObjectName: ObjectNames, family: string) => ({ capabilityId: `domain01:${sourceObjectName}`,
      family, sourceObjectName, effectiveLevel: 1, movementDomains: [], targetDomains: [], produces: [],
      constructs: [], researches: [], gathers: [], housingCapacity: null, housingCost: null, cargoCapacity: null });
    const catalog = { schemaVersion: 1, generation: 1, unsupported: [], entries: [
      { ...entry(ObjectNames.Sandhold, "producer"), produces: [ObjectNames.TivaraSlingshotFemale] },
      { ...entry(ObjectNames.TivaraSlingshotFemale, "ranged"), movementDomains: ["ground"],
        targetDomains: ["ground", "water", "air"], housingCost: 1 },
      { ...entry(ObjectNames.TivaraDock, "producer"), produces: [...tivaraDockDefinition.components.production.availableProduceActors] },
      { ...entry(ObjectNames.CommonBoat, "transport"), movementDomains: ["water"],
        housingCost: commonBoatDefinition.components.housingCost.housingNeeded,
        constructionProfile: { resourceCost: commonBoatDefinition.components.productionCost.resources,
          footprintRadiusTiles: 0, visionRange: commonBoatDefinition.components.vision.range,
          navigableHeight: null, enterHeight: null, exitHeight: null } },
      { ...entry(ObjectNames.VikingBoat, "naval"), movementDomains: ["water"], targetDomains: ["ground", "water"],
        housingCost: vikingBoatDefinition.components.housingCost.housingNeeded,
        constructionProfile: { resourceCost: vikingBoatDefinition.components.productionCost.resources,
          footprintRadiusTiles: 0, visionRange: vikingBoatDefinition.components.vision.range,
          requiredObjectNames: [ObjectNames.TivaraDock], navigableHeight: null, enterHeight: null, exitHeight: null } }
    ] } as unknown as AiCapabilityCatalog;
    const observed = (id: string) => ({ ...createAiTestOwnedActor(id), observedTick: 0,
      logicalPosition: { status: "known" as const, value: { x: 0, y: 0, z: 0 }, observedTick: 0 },
      accessNodeId: { status: "known" as const, value: node, observedTick: 0 },
      effectiveLevel: { status: "known" as const, value: 1, observedTick: 0 } });
    const worker = { ...observed("worker"), activeOrder: { status: "known" as const, observedTick: 0,
      value: { orderType: OrderType.Gather, targetActorId: "forest" } } };
    const main = { ...observed("main"), objectName: ObjectNames.Sandhold };
    const dock = { ...observed("dock"), objectName: ObjectNames.TivaraDock };
    const source = { ...observed("forest"), objectName: ObjectNames.Tree1, owner: null,
      relation: "neutral" as const, visibility: "visible" as const, resourceState: { status: "known" as const,
        observedTick: 0, value: { resourceType: ResourceType.Wood,
          available: { status: "known" as const, value: 120, observedTick: 0 },
          carried: { status: "unknown" as const, reason: "not_observed" as const },
          growthReadyTick: { status: "unknown" as const, reason: "not_observed" as const },
          serviceCapacity: { status: "known" as const, value: 4, observedTick: 0 } } } };
    const base = { ...createAiTestObservation(), tick: 0, actors: [main, dock, worker, source],
      resources: [ResourceType.Wood, ResourceType.Stone, ResourceType.Minerals].map((resourceType) => ({
        resourceType, stockpile: 200, reservedUnspent: 0, obligationsDue: 0,
        deliveredIncomePerMinute: { status: "known" as const, value: 0, observedTick: 0 }
      })), map: { bounds: { status: "known" as const, value: { width: 2, height: 1 }, observedTick: 0 },
        staticRevision: 1, frontierAccessNodeIds: [], scoutCoverageAccessNodeIds: [], dynamicObstacleActorIds: [],
        regionGeneration: { generation: 1, status: "ready" as const, continuationCursor: 0 }, accessGraph: graph.graph } };
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const initial = createAiBrainState({ playerNumber: 1, faction: FactionType.Tivara, profile, tick: 0,
      archetypeId: "opening:1:balanced" });
    const manager = new AiAdaptationManager(profile, () => catalog);
    const quiet = manager.propose(base, initial);
    expect(quiet.evaluated).toBe(true);
    expect(quiet.intents.some((intent) => intent.kind === "produce" &&
      [ObjectNames.CommonBoat, ObjectNames.VikingBoat].includes(intent.objectName))).toBe(false);
    expect(quiet.statePatch?.adaptationDemands ?? []).not.toContainEqual(
      expect.objectContaining({ demandId: "demand:adapt:water_control" }));

    const coast = { ...observed("coastal-workmill"), objectName: ObjectNames.WorkMill, owner: 2,
      relation: "enemy" as const, visibility: "visible" as const, observedTick: 0,
      accessNodeId: { status: "known" as const, value: node, observedTick: 0 },
      capabilities: [{ id: "coastal-workmill:drop-off", family: "drop_off" as const, level: 1, domains: [], targetDomains: [],
        capacity: { status: "known" as const, value: 0, observedTick: 0 } }] };
    const positive = { ...base, actors: [...base.actors, coast] };
    const sighting = manager.propose(positive, initial);
    expect(sighting.evaluated).toBe(true);
    expect(sighting.statePatch?.adaptation?.evidence).toContainEqual(
      expect.objectContaining({ kind: "water_or_transport", permittedFacts: ["visible_coastal_objective"] }));
    if (!sighting.statePatch?.adaptation) throw new Error("domain01_coastal_evidence_missing");
    const confirmed = manager.propose({ ...positive, tick: 1 }, { ...initial, economyProduction: {
      ...initial.economyProduction, adaptation: sighting.statePatch.adaptation } });
    expect(confirmed.intents).toContainEqual(expect.objectContaining({ kind: "produce", objectName: ObjectNames.VikingBoat }));

    const scene = {
      events: { once: jest.fn() },
      time: { delayedCall: (_delay: number, done: () => void) => done() }
    } as unknown as Phaser.Scene;
    const actor = { once: jest.fn(), scene, active: true } as unknown as Phaser.GameObjects.GameObject;
    const forest = { scene, active: true } as Phaser.GameObjects.GameObject;
    jest.mocked(getActorComponent).mockReturnValue(undefined);
    const actualSource = new ResourceSourceComponent(forest, { ...tree1Definition.components.resourceSource, cooldown: 0 });
    const extractResources = jest.spyOn(actualSource, "extractResources");
    jest.mocked(getActorComponent).mockImplementation((object, component) =>
      (object === forest && component === ResourceSourceComponent ? actualSource
        : component === IdComponent && object === actor ? { id: "worker" }
          : component === IdComponent && object === forest ? { id: "forest" } : undefined) as never);
    expect(getActorComponent(actor, IdComponent)?.id).toBe(worker.actorId);
    expect(getActorComponent(forest, IdComponent)?.id).toBe(worker.activeOrder.value.targetActorId);
    const board = new PawnAiBlackboard();
    board.applyPlayerOrder(new OrderData(OrderType.Gather, { targetGameObject: forest, targetGameObjectId: "forest" }), false);
    const active = board.pullNextPlayerOrder();
    board.setCurrentOrder(active);
    expect(board.getCurrentOrder()?.orderType).toBe(worker.activeOrder.value.orderType);
    expect(board.getCurrentOrder()?.data.targetGameObjectId).toBe(worker.activeOrder.value.targetActorId);
    const gatherer = new GathererComponent(actor, { resourceSourceGameObjectClasses: [], resourceSweepRadius: 10 });
    gatherer.carriedResourceType = ResourceType.Wood;
    gatherer.currentResourceSource = forest;
    if (!active?.data.targetGameObject) throw new Error("domain01_land_order_target_missing");
    expect(await gatherer.gatherResources(active.data.targetGameObject)).toBe(10);
    expect(extractResources).toHaveBeenCalledWith(actor, 1);
    expect(gatherer.carriedResourceAmount).toBe(10);
    expect(actualSource.getCurrentResources()).toBe(110);
  });
  it("initializes facade owners after constructor parameters and retains the native actor receiver", async () => {
    const actor = { once: jest.fn() } as unknown as Phaser.GameObjects.GameObject;
    const target = {} as Phaser.GameObjects.GameObject,
      extractResources = jest.fn(async () => 1);
    jest.mocked(getActorComponent).mockImplementation((_actor, component) =>
      component === ResourceSourceComponent
        ? ({
            getResourceType: () => ResourceType.Wood,
            canAcceptGatherer: () => true,
            extractResources,
            resourceSourceDefinition: {}
          } as never)
        : undefined
    );
    const facade = new GathererComponent(actor, { resourceSourceGameObjectClasses: [], resourceSweepRadius: 10 });
    facade.carriedResourceType = ResourceType.Wood;
    facade.currentResourceSource = target;
    expect(await facade.gatherResources(target)).toBe(1);
    expect(extractResources).toHaveBeenCalledWith(actor, 1);
    expect(facade.carriedResourceAmount).toBe(1);
  });
  it("retains the selected source across extraction and uses the live carried amount at completion", async () => {
    const f = fixture();
    let resolve: ((value: number) => void) | undefined;
    const extraction = new Promise<number>((settle) => {
      resolve = settle;
    });
    const extractResources = jest.fn(() => extraction);
    jest
      .mocked(getActorComponent)
      .mockImplementation((_actor, component) =>
        component === ResourceSourceComponent
          ? ({ extractResources, canAcceptGatherer: () => true, resourceSourceDefinition: {} } as never)
          : undefined
      );
    const pending = f.execution.gatherResources(f.target);
    expect(extractResources).toHaveBeenCalledWith(f.actor, 1);
    f.state.currentResourceSource = null;
    f.state.carriedResourceAmount = 2;
    if (!resolve) throw new Error("extraction_not_started");
    resolve(1);
    expect(await pending).toBe(1);
    expect(f.state.carriedResourceAmount).toBe(3);
    expect(f.state.cooldownStartedTick).toBe(7);
    expect(f.callbacks.leaveCurrentResourceSource).toHaveBeenCalledTimes(1);
  });

  it("keeps native drop-off arguments before the await and subtracts from live cargo afterwards", async () => {
    const f = fixture();
    let resolve: ((value: number) => void) | undefined;
    const returned = new Promise<number>((settle) => {
      resolve = settle;
    });
    const returnResources = jest.fn(() => returned);
    jest
      .mocked(getActorComponent)
      .mockImplementation((_actor, component) =>
        component === ResourceDrainComponent ? ({ returnResources } as never) : undefined
      );
    const pending = f.execution.returnResources(f.target);
    expect(returnResources).toHaveBeenCalledWith(f.actor, ResourceType.Wood, 1);
    f.state.carriedResourceAmount = 3;
    if (!resolve) throw new Error("return_not_started");
    resolve(1);
    expect(await pending).toBe(1);
    expect(f.state.carriedResourceAmount).toBe(2);
  });

  it("does not credit and subtract one pile twice when another return starts during the drain wait", async () => {
    const f = fixture();
    let resolve: ((value: number) => void) | undefined;
    const pending = new Promise<number>((settle) => {
      resolve = settle;
    });
    const returnResources = jest.fn(() => pending);
    jest.mocked(getActorComponent).mockReturnValue({ returnResources } as never);
    const first = f.execution.returnResources(f.target);
    const overlapping = f.execution.returnResources({} as Phaser.GameObjects.GameObject);
    expect(returnResources).toHaveBeenCalledTimes(1);
    expect(await overlapping).toBe(0);
    if (!resolve) throw new Error("return_not_started");
    resolve(1);
    expect(await first).toBe(1);
    expect(f.state.carriedResourceAmount).toBe(0);
    expect(f.callbacks.setCarriedResourceAmount).toHaveBeenCalledTimes(1);
    f.state.carriedResourceType = ResourceType.Wood;
    f.state.carriedResourceAmount = 1;
    returnResources.mockResolvedValue(1);
    expect(await f.execution.returnResources(f.target)).toBe(1);
    expect(returnResources).toHaveBeenCalledTimes(2);
  });

  it("preserves rejection without cargo callbacks and cooldown early return without extraction", async () => {
    const f = fixture(),
      error = new Error("native_drain");
    jest.mocked(getActorComponent).mockReturnValue({ returnResources: () => Promise.reject(error) } as never);
    await expect(f.execution.returnResources(f.target)).rejects.toBe(error);
    expect(f.callbacks.setCarriedResourceAmount).not.toHaveBeenCalled();
    jest.mocked(getActorComponent).mockClear();
    f.state.remainingCooldown = 1;
    expect(await f.execution.gatherResources(f.target)).toBe(0);
    expect(getActorComponent).not.toHaveBeenCalled();
  });

  it("keeps immediate gathering credit on the source owner and returns extraction independently of the whole pile", async () => {
    const f = fixture();
    jest.mocked(getActorComponent).mockImplementation((_actor, component) =>
      component === ResourceSourceComponent
        ? ({
            extractResources: async () => 2,
            canAcceptGatherer: () => true,
            getCurrentResources: () => 0,
            resourceSourceDefinition: { needsReturnToDrain: false }
          } as never)
        : component === OwnerComponent
          ? ({ getOwner: () => 2 } as never)
          : undefined
    );
    jest.mocked(getPlayer).mockReturnValue({} as never);
    expect(await f.execution.gatherResources(f.target)).toBe(2);
    expect(emitResource).toHaveBeenCalledWith(f.actor.scene, "resource.added", { wood: 3 }, 2);
    expect(f.state.carriedResourceAmount).toBe(0);
  });
  it("keeps zero-cargo extraction owned and forbids overlapping extraction/return until settlement", async () => {
    const f = fixture();
    let resolve!: (amount: number) => void;
    const extractResources = jest.fn(
      () =>
        new Promise<number>((settle) => {
          resolve = settle;
        })
    );
    jest
      .mocked(getActorComponent)
      .mockImplementation((_actor, component) =>
        component === ResourceSourceComponent
          ? ({ extractResources, canAcceptGatherer: () => true, resourceSourceDefinition: {} } as never)
          : undefined
      );
    f.state.carriedResourceAmount = 0;
    const pending = f.execution.gatherResources(f.target);
    expect(f.execution.inFlight).toBe(true);
    expect(await f.execution.gatherResources(f.target)).toBe(0);
    expect(await f.execution.returnResources(f.target)).toBe(0);
    expect(extractResources).toHaveBeenCalledTimes(1);
    resolve(1);
    await pending;
    expect(f.execution.inFlight).toBe(false);
    expect(f.state.carriedResourceAmount).toBe(1);
  });
  it("releases extraction ownership after a native error", async () => {
    const f = fixture();
    jest.mocked(getActorComponent).mockImplementation((_actor, component) =>
      component === ResourceSourceComponent
        ? ({
            extractResources: async () => {
              throw new Error("extract failed");
            },
            canAcceptGatherer: () => true,
            resourceSourceDefinition: {}
          } as never)
        : undefined
    );
    await expect(f.execution.gatherResources(f.target)).rejects.toThrow("extract failed");
    expect(f.execution.inFlight).toBe(false);
  });

  it.each(["neutral", "depleted_owned"] as const)(
    "credits immediate %s crop after extraction removes the source",
    async (branch) => {
      const f = fixture();
      let removed = false;
      const owner = { getOwner: () => 5 },
        carrier = { getOwner: () => 2 };
      jest.mocked(getActorComponent).mockImplementation((actor, component) =>
        component === ResourceSourceComponent
          ? ({
              extractResources: async () => {
                removed = true;
                return 2;
              },
              canAcceptGatherer: () => true,
              getCurrentResources: () => 0,
              resourceSourceDefinition: { needsReturnToDrain: false }
            } as never)
          : component === OwnerComponent
            ? ((actor === f.actor ? carrier : !removed && branch === "depleted_owned" ? owner : undefined) as never)
            : undefined
      );
      jest.mocked(getPlayer).mockReturnValue({} as never);
      expect(await f.execution.gatherResources(f.target)).toBe(2);
      expect(emitResource).toHaveBeenCalledWith(
        f.actor.scene,
        "resource.added",
        { wood: 3 },
        branch === "neutral" ? 2 : 5
      );
      expect(f.state.carriedResourceAmount).toBe(0);
    }
  );
});
