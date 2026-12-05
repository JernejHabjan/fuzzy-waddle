import Phaser from "phaser";
import { ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { PureAiBrain } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/ai-brain";
import { createAiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-profile-defaults";
import { bindAiChildIncomeCommand } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/state/bind-ai-child-income-command";
import type { AiIntent } from "@fuzzy-waddle/probable-waffle-gameplay";
import { OrderData } from "../../../../ai/OrderData";
import { OrderType } from "../../../../ai/order-type";
import { PawnResourceServiceObservation } from "../../../../prefabs/ai-agents/resources/pawn-resource-service-observation";
import { AiChildIncomeObservation } from "../../../../player/ai-controller/observation/economy/ai-child-income-observation";
import { PawnAiController } from "../../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { getActorComponent } from "../../../../data/actor-component";
import { onObjectReady } from "../../../../data/game-object-helper";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { fieldDefinition } from "../../../../prefabs/buildings/shared/Field/field.definition";
import { GathererComponent } from "../gatherer-component";
import { ResourceDrainComponent } from "../resource-drain-component";
import { OwnerComponent } from "../../owner-component";
import { createLocalResourceScene } from "../../../../core/tests/local-resource-scene-fixture";
import { ResourceSourceComponent } from "../resource-source-component";
import { ResourceServiceObservation } from "../resource-service-observation";
import type { ResourceServiceEvent } from "../resource-service-event";
import { TendableComponent } from "../../tendable/tendable-component";
import { createDefaultGatherData } from "../create-default-gather-data";
import { PawnAiBlackboard } from "../../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { PlayerPawnAiControllerAgent } from "../../../../prefabs/ai-agents/controller/player-pawn-ai-controller.agent";
import { AiRecoveryManager } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/recovery/ai-recovery-manager";
import { aiDeadline } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/ai-core-types";
import { createAiProductionPolicyFixture } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/production/ai-production-policy-fixture";
import { createAiTestObservation } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn(),
  isSceneActive: () => true,
  getGameObjectVisibility: jest.fn(),
  getGameObjectRenderedTransform: jest.fn()
}));

/** Native source, cargo and simulation waits; the Field starts ripe to isolate collection from crop growth. */
function fixture(scene = new Phaser.Scene()) {
  const events = new Phaser.Events.EventEmitter();
  Object.assign(scene, {
    events,
    time: { timeScale: 1 },
    scene: { scene, isActive: () => true },
    sys: { isActive: () => true, queueDepthSort: () => undefined }
  });
  const ticks = new SimulationTickService(scene);
  jest
    .mocked(getSceneService)
    .mockImplementation((_scene, token) => (token === SimulationTickService ? ticks : undefined));
  jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));
  const worker = new Phaser.GameObjects.GameObject(scene, "food-throughput-worker");
  const field = new Phaser.GameObjects.GameObject(scene, "food-throughput-field");
  const source = new ResourceSourceComponent(field, fieldDefinition.components.resourceSource);
  jest
    .mocked(getActorComponent)
    .mockImplementation((actor, token) => (actor === field && token === ResourceSourceComponent ? source : undefined));
  const gatherer = new GathererComponent(worker, { resourceSourceGameObjectClasses: [], resourceSweepRadius: 10 });
  jest.mocked(getActorComponent).mockImplementation((actor, token) => {
    if (actor === field && token === ResourceSourceComponent) return source;
    if (actor === worker && token === GathererComponent) return gatherer;
    return undefined;
  });
  expect(gatherer.startGatheringResources(field)).toBe(true);
  const advance = (count: number) => {
    for (let index = 0; index < count; index++) events.emit(Phaser.Scenes.Events.UPDATE, 0, 50);
  };
  return { scene, worker, field, source, gatherer, advance };
}

describe("shared food gathering throughput", () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    { label: "original", matching: true, restore: false, resourceType: ResourceType.Food, actorId: "worker" },
    { label: "other command", matching: false, restore: false, resourceType: ResourceType.Food, actorId: "worker" },
    { label: "restore while gathering", matching: true, restore: true, resourceType: ResourceType.Food, actorId: "worker" },
    { label: "food for wood parent", matching: true, restore: false, resourceType: ResourceType.Wood, actorId: "worker" },
    { label: "other worker", matching: true, restore: false, resourceType: ResourceType.Food, actorId: "other-worker" }
  ])("H-04 projects native credit only for valid child lineage: $label", async ({ matching, restore, resourceType, actorId }) => {
    const { scene, player, changes } = createLocalResourceScene();
    const f = fixture(scene), deposit = new Phaser.GameObjects.GameObject(scene, "deposit"), board = new PawnAiBlackboard();
    const clock = getSceneService(scene, SimulationTickService)!;
    let drain: ResourceDrainComponent;
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (actor === f.field && token === ResourceSourceComponent) return f.source;
      if (actor === f.worker && token === GathererComponent) return f.gatherer;
      if (actor === f.worker && token === PawnAiController) return { blackboard: board } as never;
      if (actor === deposit && token === ResourceDrainComponent) return drain;
      if ((actor === deposit || actor === f.worker) && token === OwnerComponent) return { getOwner: () => 1 } as never;
      if (actor === f.worker && token === IdComponent) return { id: "worker" } as never;
      if (actor === f.field && token === IdComponent) return { id: "field" } as never;
      return undefined;
    });
    drain = new ResourceDrainComponent(deposit, { cooldown: 50, resourceTypes: [ResourceType.Food] });
    const receipts = new AiChildIncomeObservation(() => 1,
      (id) => id === actorId ? f.worker : id === "field" ? f.field : undefined, () => clock.currentTick);
    const order = new OrderData(OrderType.Gather, { targetGameObject: f.field,
      commandContext: { playerNumber: 1, actorIds: ["worker"], execution: { schemaVersion: 1, source: "ai",
        commandId: matching ? "original" : "other", commitmentKey: "child", authorityEpoch: 0, sequence: 1 } } });
    const ai = createAiProductionPolicyFixture();
    const child = { planId: "plan:child" as const, expectedEvidenceKinds: ["income_delivered" as const],
      lastUsefulProgress: null, milestoneDeadline: aiDeadline(100), blockerId: null, recoveryEpisodeIds: [] };
    const parent = { ...child, planId: "plan:parent" as const, evidenceBinding: { childPlanId: child.planId,
      actorId, sourceId: "field", resourceType } };
    const intent: AiIntent = { kind: "assign_gatherers", planId: child.planId, actorIds: [actorId],
      sourceActorId: "field", resourceType, intentId: "intent:gather", effectId: "effect:gather", demandId: null,
      lane: "essential_economy", proposedTick: 0, urgencyClass: 0, utility: 1, preconditions: [], claims: [], reasonCode: "test" };
    const state = bindAiChildIncomeCommand({ ...ai.state, progress: [parent, child] }, [intent], [{ kind: "dispatched", tick: 0,
      identity: { matchId: "match", playerNumber: 1, authorityEpoch: 0, sequence: 1, commandId: "original",
        intentId: intent.intentId, effectId: intent.effectId } }]);
    receipts.sync(state);
    const brain = new PureAiBrain(createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
      [new AiRecoveryManager(() => ai.catalog)]);
    try {
      f.advance(449);
      const gather = PawnResourceServiceObservation.invoke(f.worker, board, order, f.field, "gather",
        (execution) => f.gatherer.gatherResources(f.field, execution));
      if (restore) ResourceServiceObservation.change(f.worker, f.gatherer,
        () => ({ amount: f.gatherer.carriedResourceAmount, resourceType: f.gatherer.carriedResourceType }),
        { reason: "restore" }, () => undefined);
      f.advance(40);
      expect(await gather).toBe(5);
      const before = player.getResources().food;
      const delivery = PawnResourceServiceObservation.invoke(f.worker, board, order, deposit, "drop_off",
        (execution) => f.gatherer.returnResources(deposit, execution));
      f.advance(1);
      expect(await delivery).toBe(5);
      expect(player.getResources().food).toBe(before + 5);
      expect(receipts.through(489)).toHaveLength(0);
      const effects = receipts.through(500);
      const attributed = matching && !restore && resourceType === ResourceType.Food && actorId === "worker";
      expect(effects).toHaveLength(attributed ? 1 : 0);
      const result = brain.step({ ...ai.observation, tick: 500, childProgressEffects: effects }, state, []);
      expect(result.nextState.recovery.records.some((entry) => entry.planId === parent.planId)).toBe(!attributed);
      expect(result.nextState.progress[0]?.lastUsefulProgress?.receiptId ?? null)
        .toBe(attributed ? "receipt:income:original" : null);
      receipts.committed(effects);
      expect(receipts.through(500)).toHaveLength(0);
    } finally {
      receipts.dispose(); changes.complete(); f.scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
      f.worker.destroy(); f.field.destroy(); deposit.destroy();
    }
  });

  it.each([0, 5, 10])("recognizes actual restored cargo amount %s independently of pack capacity", (amount) => {
    const f = fixture();
    try {
      f.gatherer.setData({ carriedResourceAmount: amount, carriedResourceType: ResourceType.Food });
      const resources = new PlayerPawnAiControllerAgent(f.worker, new PawnAiBlackboard());
      expect(resources.HasCarriedResources()).toBe(amount > 0);
      expect(resources.GatherCapacityFull()).toBe(amount === 10);
      expect(f.gatherer.getData().carriedResourceAmount).toBe(amount);
    } finally {
      f.scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
      f.worker.destroy();
      f.field.destroy();
    }
  });

  it("fills a ten-food pack in two native harvests and retains cargo until drop-off", async () => {
    const f = fixture();
    try {
      const first = f.gatherer.gatherResources(f.field);
      f.advance(40);
      expect(await first).toBe(5);
      expect(f.gatherer.carriedResourceAmount).toBe(5);
      expect(f.gatherer.isCapacityFull()).toBe(false);
      f.advance(20);
      expect(f.gatherer.remainingCooldown).toBe(0);
      const second = f.gatherer.gatherResources(f.field);
      f.advance(40);
      expect(await second).toBe(5);
      expect(f.gatherer.carriedResourceAmount).toBe(10);
      expect(f.gatherer.isCapacityFull()).toBe(true);
      expect(f.gatherer.currentResourceSource).toBeNull();
      expect(f.source.getCurrentResources()).toBe(20);
    } finally {
      f.scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
      f.worker.destroy();
      f.field.destroy();
    }
  });

  it("finishes Field extraction after twenty simulation ticks with wall time frozen", async () => {
    const f = fixture();
    const wallTime = jest.spyOn(Date, "now").mockReturnValue(1000);
    try {
      let completed = false;
      const pending = f.source.extractResources(f.worker, 5).then((amount) => {
        completed = true;
        return amount;
      });
      f.advance(19);
      await Promise.resolve();
      expect(completed).toBe(false);
      f.advance(1);
      await Promise.resolve();
      await Promise.resolve();
      expect(completed).toBe(true);
      expect(await pending).toBe(5);
    } finally {
      wallTime.mockRestore();
      f.scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
      f.worker.destroy();
      f.field.destroy();
    }
  });

  it("regrows a depleted Field around fifteen simulated seconds of assigned tending", () => {
    const f = fixture();
    const crops = new TendableComponent(f.field, fieldDefinition.components.tendable);
    try {
      expect(crops.assignTender(f.worker)).toBe(true);
      expect(f.source.getCurrentResources()).toBe(0);
      f.advance(299);
      expect(crops.isReadyForHarvest()).toBe(false);
      expect(f.source.getCurrentResources()).toBe(0);
      // Floating-point accumulation may finish on the next 50 ms tick.
      f.advance(2);
      expect(crops.isReadyForHarvest()).toBe(true);
      expect(f.source.getCurrentResources()).toBe(30);
    } finally {
      f.scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
      f.worker.destroy();
      f.field.destroy();
    }
  });

  it("H-03 retains a growing original Field across the watchdog boundary and credits its harvest", async () => {
    const { scene, player, changes } = createLocalResourceScene();
    const f = fixture(scene);
    const crops = new TendableComponent(f.field, fieldDefinition.components.tendable);
    const deposit = new Phaser.GameObjects.GameObject(f.scene, "food-deposit");
    const serviceEvents: ResourceServiceEvent[] = [];
    const release = ResourceServiceObservation.subscribe(f.worker, (event) => serviceEvents.push(event));
    const ai = createAiProductionPolicyFixture();
    const manager = new AiRecoveryManager(() => ai.catalog);
    const work = {
      planId: "plan:field-growth" as const,
      expectedEvidenceKinds: ["prerequisite_completed" as const],
      lastUsefulProgress: null,
      milestoneDeadline: aiDeadline(301),
      blockerId: null,
      recoveryEpisodeIds: []
    };
    const state = { ...ai.state, lastCommittedTick: 0, progress: [work] };
    const observed = createAiTestObservation();
    try {
      expect(crops.assignTender(f.worker)).toBe(true);
      let priorTick = 0;
      for (const tick of [199, 200, 201]) {
        f.advance(tick - priorTick);
        priorTick = tick;
        const proposal = manager.propose({ ...observed, tick }, state);
        expect(crops.isReadyForHarvest()).toBe(false);
        expect(crops.growthPercent).toBeGreaterThan(0);
        expect(proposal.statePatch?.recovery?.records.some((record) => record.planId === work.planId)).toBe(false);
        expect(proposal.intents.some((intent) => intent.kind === "stop" || intent.kind === "concede")).toBe(false);
      }
      f.advance(100);
      expect(crops.isReadyForHarvest()).toBe(true);
      const harvested = f.gatherer.gatherResources(f.field);
      f.advance(40);
      expect(await harvested).toBe(5);
      expect(f.gatherer.carriedResourceAmount).toBe(5);
      expect(f.source.getCurrentResources()).toBe(25);
      let drain: ResourceDrainComponent;
      jest.mocked(getActorComponent).mockImplementation((actor, token) => {
        if (actor === f.field && token === ResourceSourceComponent) return f.source;
        if (actor === f.worker && token === GathererComponent) return f.gatherer;
        if (actor === deposit && token === ResourceDrainComponent) return drain;
        if (actor === deposit && token === OwnerComponent) return { getOwner: () => 1 } as never;
        return undefined;
      });
      drain = new ResourceDrainComponent(deposit, { cooldown: 50, resourceTypes: [ResourceType.Food] });
      const before = player.getResources().food;
      const returned = f.gatherer.returnResources(deposit);
      f.advance(1);
      expect(await returned).toBe(5);
      expect(player.getResources().food).toBe(before + 5);
      expect(f.gatherer.carriedResourceAmount).toBe(0);
      const loaded = serviceEvents.filter((event) => event.kind === "cargo_changed" && event.change.reason === "added");
      const offered = serviceEvents.find((event) => event.kind === "cargo_offered");
      const credits = serviceEvents.filter((event) => event.kind === "resource_credit");
      expect(loaded).toHaveLength(1);
      expect(loaded[0]?.kind === "cargo_changed" && loaded[0].change.target === f.field).toBe(true);
      expect(credits).toHaveLength(1);
      expect(offered?.context).toBeDefined();
      expect(credits[0]?.context).toBe(offered?.context);
      expect(credits[0]?.target === deposit).toBe(true);
      expect(credits[0]).toMatchObject({
        beneficiary: 1, resourceType: ResourceType.Food, amount: 5,
        callbackCount: 1, balanceMatches: true, application: expect.any(Object)
      });
    } finally {
      release();
      changes.complete();
      f.scene.events.emit(Phaser.Scenes.Events.SHUTDOWN);
      f.worker.destroy();
      f.field.destroy();
      deposit.destroy();
    }
  });

  it("keeps non-food profiles unchanged and gives each component independent profiles", () => {
    const first = createDefaultGatherData();
    const second = createDefaultGatherData();
    for (const type of [ResourceType.Wood, ResourceType.Stone, ResourceType.Minerals]) {
      expect(first.find((entry) => entry.resourceType === type)).toEqual({
        resourceType: type,
        capacity: 3,
        amountPerGathering: 1,
        cooldown: 1000,
        range: 1,
        needsReturnToDrain: true
      });
    }
    expect(first).not.toBe(second);
    expect(first.find((entry) => entry.resourceType === ResourceType.Food)).not.toBe(
      second.find((entry) => entry.resourceType === ResourceType.Food)
    );
  });
});
