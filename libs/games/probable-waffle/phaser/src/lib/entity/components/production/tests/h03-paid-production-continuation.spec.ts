import Phaser from "phaser";
import { NEVER, Subject } from "rxjs";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { AiRecoveryManager } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/recovery/ai-recovery-manager";
import { aiDeadline } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/ai-core-types";
import { createAiProductionPolicyFixture } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/production/ai-production-policy-fixture";
import { createAiTestObservation } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";
import { getActorComponent } from "../../../../data/actor-component";
import { ActorData, ActorDataKey } from "../../../../data/actor-data";
import { createLocalResourceScene } from "../../../../core/tests/local-resource-scene-fixture";
import { getSceneInitializers, getSceneService } from "../../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { CommandBusService } from "../../../../world/services/multiplayer/command-bus.service";
import { SceneActorCreator } from "../../../../world/services/scene-actor-creator";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import type GameProbableWaffleScene from "../../../../world/scenes/GameProbableWaffleScene";
import { PRODUCTION_SPATIAL_AUTHORITY_EVENT, type ProductionSpatialAuthorityEvent } from
  "../../../../world/services/multiplayer/production-spatial-authority-event";
import { TechTreeService } from "../../../../data/tech-tree/tech-tree.service";
import { IsoHelper } from "../../../../world/tilemap/iso-helper";
import { QueueComponent } from "../../queue/queue-component";
import { ProductionComponent } from "../production-component";
import { OwnerComponent } from "../../owner-component";
import { GathererComponent } from "../../resource/gatherer-component";
import { RepresentableComponent } from "../../representable-component";
import { generalWorkerDefinitions } from "../../../../prefabs/characters/shared/worker/worker-shared.definition";
import { sandholdDefinition } from "../../../../prefabs/buildings/tivara/Sandhold/sandhold.definition";
import { tivaraWorkerDefinition } from "../../../../prefabs/characters/tivara/tivara-worker/tivara-worker.definition";
import { getPwActorDefinition } from "../../../../prefabs/definitions/actor-definitions";

jest.mock("../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn(), getSceneInitializers: jest.fn()
}));
jest.mock("../../../../prefabs/definitions/actor-definitions", () => ({ getPwActorDefinition: jest.fn() }));

it("H-03 creates one registered worker from the original paid queue item", () => {
  const events = new Phaser.Events.EventEmitter();
  const spatial: ProductionSpatialAuthorityEvent[] = [];
  events.on(PRODUCTION_SPATIAL_AUTHORITY_EVENT, (event: ProductionSpatialAuthorityEvent) => spatial.push(event));
  const { scene, player, changes } = createLocalResourceScene();
  const added = jest.fn((actor: Phaser.GameObjects.GameObject) => actor);
  Object.assign(scene, {
    events, sys: { game: { config: {} }, isActive: () => true, queueDepthSort: () => undefined },
    add: { existing: added }
  });
  const producer = Object.assign(new Phaser.GameObjects.GameObject(scene, "Sandhold"), {
    name: "Sandhold", hasTransformComponent: true, getBounds: () => ({ width: 10, height: 20 })
  });
  // Use the canonical non-rendering worker prefab and retain its applicable physical components.
  const worker = tivaraWorkerDefinition.components;
  jest.mocked(getPwActorDefinition).mockImplementation((name) => name === ObjectNames.TivaraWorker
    ? { components: { representable: worker?.representable, owner: worker?.owner, gatherer: worker?.gatherer } }
    : undefined);
  jest.mocked(getSceneInitializers).mockReturnValue({ sceneInitialized: NEVER } as never);
  const creator = new SceneActorCreator(scene as GameProbableWaffleScene);
  const actors = new ActorIndexSystem(scene);
  const tick$ = new Subject<number>();
  let tick = 0;
  const reportPersistedOutcome = jest.fn();
  const startingFood = player.getResources().food;
  const resourceChanges = jest.fn();
  const resourceSubscription = changes.subscribe(resourceChanges);
  jest.spyOn(IsoHelper, "isometricTileToWorldXY").mockReturnValue({ x: 100, y: 200 });
  jest.mocked(getSceneService).mockImplementation((_scene, service) => {
    if (service === SimulationTickService) return { tick$, get currentTick() { return tick; } } as never;
    if (service === CommandBusService) return { reportPersistedOutcome } as never;
    if (service === SceneActorCreator) return creator as never;
    if (service === ActorIndexSystem) return actors as never;
    if (service === TechTreeService) return { isContentAllowed: () => true, registerActorUnlock: jest.fn() } as never;
    return undefined;
  });
  const queue = new QueueComponent(producer, { queueCount: 1, capacityPerQueue: 1 });
  producer.setData(ActorDataKey, new ActorData(new Map([[QueueComponent, queue]]), new Map()));
  const production = Object.assign(Object.create(ProductionComponent.prototype) as ProductionComponent, {
    gameObject: producer, disposed: false, starting: false,
    productionDefinition: sandholdDefinition.components.production,
    ownerComponent: { getOwner: () => 1 },
    rallyPoint: { isSet: () => false },
    navigationService: { getSpawnPointAroundGameObject: () => ({ x: 3, y: 4 }) },
    productionProgressSubject: new Subject(), queueChangeSubject: new Subject()
  });
  queue.registerProductionComponent(production);
  const ai = createAiProductionPolicyFixture();
  const manager = new AiRecoveryManager(() => ai.catalog);
  const work = { planId: "plan:paid-training" as const, expectedEvidenceKinds: ["production_ready" as const],
    lastUsefulProgress: null, milestoneDeadline: aiDeadline(205), blockerId: null, recoveryEpisodeIds: [] };
  const state = { ...ai.state, lastCommittedTick: 0, progress: [work] };
  const command = { playerNumber: 1, actorIds: ["producer"], execution: { schemaVersion: 1 as const,
    commandId: "original-paid", commitmentKey: "original-paid", source: "ai" as const, authorityEpoch: 1, sequence: 1 } };
  try {
    const cost = generalWorkerDefinitions.components?.productionCost;
    if (!cost) throw new Error("worker_production_cost_missing");
    // Retain the definition-backed price; extend only this fixture's duration to 205 ticks.
    expect(production.startProduction({ actorName: ObjectNames.TivaraWorker,
      costData: { ...cost, productionTime: 10250 }
    }, command)).toBeNull();
    const original = queue.allItems[0];
    expect(original?.commandContext?.execution.commandId).toBe("original-paid");
    expect(player.getResources().food).toBe(startingFood - (cost.resources.food ?? 0));
    for (tick = 1; tick <= 205; tick++) {
      tick$.next(tick);
      if ([199, 200, 201].includes(tick)) {
        expect(queue.allItems[0]).toBe(original);
        expect(original?.remainingTime).toBe(10250 - 50 * tick);
        const proposal = manager.propose({ ...createAiTestObservation(), tick }, state);
        expect(proposal.statePatch?.recovery?.records.some((record) => record.planId === work.planId)).toBe(false);
        expect(actors.getAllIdActors()).toHaveLength(0);
      }
    }
    expect(reportPersistedOutcome).toHaveBeenCalledWith(expect.objectContaining({ kind: "completed", tick: 205,
      commandId: "original-paid" }));
    expect(added).toHaveBeenCalledTimes(1);
    const [product] = actors.getAllIdActors();
    if (!product) throw new Error("paid_worker_not_registered");
    const productId = getActorComponent(product, IdComponent)?.id;
    expect(productId).toMatch(/^sim-/);
    expect(product.name).toBe(ObjectNames.TivaraWorker);
    expect(getActorComponent(product, OwnerComponent)?.getOwner()).toBe(1);
    expect(getActorComponent(product, GathererComponent)).toBeInstanceOf(GathererComponent);
    expect(getActorComponent(product, RepresentableComponent)?.logicalWorldTransform).toEqual({ x: 100, y: 200, z: 0 });
    expect(reportPersistedOutcome).toHaveBeenCalledTimes(1);
    expect(reportPersistedOutcome.mock.calls[0]?.[0].worldLinkIds).toEqual([productId]);
    const spawn = spatial.find((event) => event.kind === "spawn");
    const output = spatial.find((event) => event.kind === "output");
    expect(spawn?.item).toBe(original);
    expect(spawn?.tile).toEqual({ x: 3, y: 4 });
    expect(output?.item).toBe(original);
    expect(output?.product === product).toBe(true);
    expect(player.getResources().food).toBe(startingFood - (cost.resources.food ?? 0));
    expect(resourceChanges).toHaveBeenCalledTimes(1);
    expect(queue.length).toBe(0);
  } finally {
    for (const product of actors.getAllIdActors()) product.destroy();
    producer.destroy();
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
    resourceSubscription.unsubscribe();
    changes.complete();
    jest.restoreAllMocks();
  }
});
