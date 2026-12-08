import { requireAiTestEntry } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";
import type { AiIntent, AiObservation } from "@fuzzy-waddle/probable-waffle-gameplay";
import { FactionType, ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { OrderType } from "../../../ai/order-type";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { PlayerAiController } from "../player-ai-controller";
import { AiChildIncomeObservation } from "../observation/economy/ai-child-income-observation";
import type Phaser from "phaser";
import { Subject } from "rxjs";
import { installAiResourceInputObserver } from "../observation/economy/ai-resource-input-observation";
import { readAiResourceInputRead, rememberAiResourceInputRead } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/economy/forecast/ai-resource-input-observation";
import { createAiProductionPolicyFixture } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/production/ai-production-policy-fixture";
import { PureAiBrain } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/ai-brain";
import { aiDeadline } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/ai-core-types";
import type { AiAuthorityState } from "@fuzzy-waddle/probable-waffle-gameplay";
import { createAiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-profile-defaults";
import { selectAiOpeningArchetype } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-opening-archetypes";

jest.mock("../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));

const baseIntent = {
  intentId: "intent:test",
  effectId: "effect:test",
  planId: "plan:opening",
  demandId: null,
  lane: "essential_economy",
  proposedTick: 20,
  urgencyClass: 0,
  utility: 900,
  preconditions: [],
  claims: [],
  reasonCode: "test"
} as const;

function controllerWithoutConstructor(): PlayerAiController {
  const controller = Object.create(PlayerAiController.prototype) as PlayerAiController;
  Reflect.set(controller, "childIncome", new AiChildIncomeObservation(() => 1, () => undefined, () => 0));
  return controller;
}

describe("PlayerAiController pure planner integration", () => {
  afterEach(() => jest.clearAllMocks());

  it("uses the match seed for its persisted opening choice", () => {
    const controller = controllerWithoutConstructor();
    const scene = {
      baseGameData: {
        gameInstance: { gameInstanceMetadata: { data: { rndSeed: 42 } } }
      }
    };
    Reflect.set(controller, "scene", scene);
    Reflect.set(controller, "player", {
      playerNumber: 1,
      playerController: {
        data: { playerDefinition: { factionType: FactionType.Tivara, difficulty: ProbableWaffleAiDifficulty.Medium } }
      }
    });
    const context = (
      controller as unknown as { getBrainMigrationContext(): { archetypeId: string } }
    ).getBrainMigrationContext();
    const expected = selectAiOpeningArchetype({
      faction: FactionType.Tivara,
      playerNumber: 1,
      profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
      seed: 42
    });

    expect(context?.archetypeId).toBe(expected.id);
    expect(expected.id).not.toBe(
      selectAiOpeningArchetype({
        faction: FactionType.Tivara,
        playerNumber: 1,
        profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium),
        seed: 1
      }).id
    );
  });

  it("resolves a fresh opening against the committed faction catalog but preserves a restored choice", () => {
    const f = createAiProductionPolicyFixture();
    const controller = controllerWithoutConstructor();
    const scene = {
      baseGameData: { gameInstance: { gameInstanceMetadata: { data: { rndSeed: 759 } } } }
    };
    const player = {
      playerNumber: 1,
      playerController: {
        data: { playerDefinition: { factionType: FactionType.Tivara, difficulty: ProbableWaffleAiDifficulty.Hard } }
      }
    };
    Reflect.set(controller, "scene", scene);
    Reflect.set(controller, "player", player);
    Reflect.set(controller, "profile", createAiProfileConfig(ProbableWaffleAiDifficulty.Hard));
    Reflect.set(controller, "playerAiControllerAgent", {
      getCommittedCapabilityCatalog: () => f.catalog
    });
    Reflect.set(controller, "brainState", {
      ...f.state,
      opening: {
        ...f.state.opening,
        archetypeId: "opening:Tivara:naval",
        selectionStatus: "pending_eligibility"
      }
    });

    const resolve = (
      controller as unknown as { resolvePendingOpeningEligibility(observation: AiObservation): boolean }
    ).resolvePendingOpeningEligibility.bind(controller);
    const pendingMap = {
      bounds: { status: "unknown", reason: "not_observed" },
      staticRevision: 1,
      frontierAccessNodeIds: [],
      scoutCoverageAccessNodeIds: [],
      dynamicObstacleActorIds: [],
      regionGeneration: { generation: 1, status: "not_ready", continuationCursor: 0 }
    } as const;
    expect(resolve({ ...f.observation, map: pendingMap })).toBe(false);
    expect(controller.getBrainState()?.opening.selectionStatus).toBe("pending_eligibility");
    expect(resolve(f.observation)).toBe(true);
    expect(controller.getBrainState()?.opening.selectionStatus).toBe("resolved");
    expect(controller.getBrainState()?.opening.archetypeId).not.toBe("opening:Tivara:naval");

    const resolvedState = controller.getBrainState();
    if (!resolvedState) throw new Error("expected_resolved_brain_state");
    Reflect.set(controller, "brainState", {
      ...resolvedState,
      opening: { ...resolvedState.opening, archetypeId: "opening:Tivara:naval" }
    });
    expect(resolve(f.observation)).toBe(true);
    expect(controller.getBrainState()?.opening.archetypeId).toBe("opening:Tivara:naval");
  });

  it("uses current authority for admission and saves the frontier after synchronous dispatch callbacks", () => {
    const f = createAiProductionPolicyFixture(),
      controller = controllerWithoutConstructor();
    let live: AiAuthorityState = { ...f.state.authority, pendingCommandIds: ["command:before"] };
    const brain = new PureAiBrain(f.profile, []),
      step = jest.fn(brain.step.bind(brain));
    Reflect.set(controller, "scene", { events: { listenerCount: () => 0 } });
    Reflect.set(controller, "player", { playerNumber: 1 });
    Reflect.set(controller, "profile", f.profile);
    Reflect.set(controller, "brainState", f.state);
    Reflect.set(controller, "brainDebugHistory", []);
    Reflect.set(controller, "pureBrain", { step });
    Reflect.set(controller, "playerAiControllerAgent", {
      getCommittedObservation: () => f.observation,
      getCommittedCapabilityCatalog: () => f.catalog
    });
    Reflect.set(controller, "getBrainCommandBridgeSnapshot", () => ({ authority: live, outcomes: [] }));
    Reflect.set(controller, "dispatchAcceptedIntents", () => {
      live = { ...live, pendingCommandIds: ["command:before", "command:during"] };
    });
    (controller as unknown as { stepPureBrain(): void }).stepPureBrain();
    expect(requireAiTestEntry(step.mock.calls, 0)[1].authority.pendingCommandIds).toEqual(["command:before"]);
    expect(controller.getBrainState()?.authority.pendingCommandIds).toEqual(["command:before", "command:during"]);
  });

  it("H-04 publishes closed native child receipts to the actual brain and commits them after dispatch", () => {
    const f = createAiProductionPolicyFixture(), controller = controllerWithoutConstructor();
    const effect = { parentPlanId: "plan:parent" as const, childPlanId: "plan:child" as const, playerNumber: 1,
      evidence: { kind: "income_delivered" as const, tick: 19, amount: 1, sourceId: "field", actorId: "worker",
        resourceType: ResourceType.Food, receiptId: "receipt:1" } };
    const receipts = { sync: jest.fn(), through: jest.fn(() => [effect]), committed: jest.fn(), dispose: jest.fn() };
    const read = { captureEpoch: 1, lossEpoch: 0, sequence: 2, playerNumber: 1, generation: 7 };
    rememberAiResourceInputRead(f.observation, read);
    const brain = new PureAiBrain(f.profile, []), step = jest.fn(brain.step.bind(brain));
    Reflect.set(controller, "childIncome", receipts);
    Reflect.set(controller, "scene", { events: { listenerCount: () => 0 } });
    Reflect.set(controller, "player", { playerNumber: 1 });
    Reflect.set(controller, "profile", f.profile);
    Reflect.set(controller, "brainState", f.state);
    Reflect.set(controller, "brainDebugHistory", []);
    Reflect.set(controller, "pureBrain", { step });
    Reflect.set(controller, "playerAiControllerAgent", {
      getCommittedObservation: () => f.observation, getCommittedCapabilityCatalog: () => f.catalog
    });
    Reflect.set(controller, "getBrainCommandBridgeSnapshot", () => ({ authority: f.state.authority, outcomes: [] }));
    const dispatch = jest.fn(() => expect(receipts.committed).not.toHaveBeenCalled());
    Reflect.set(controller, "dispatchAcceptedIntents", dispatch);
    (controller as unknown as { stepPureBrain(): void }).stepPureBrain();
    expect(step.mock.calls[0]?.[0].childProgressEffects).toEqual([effect]);
    expect(readAiResourceInputRead(step.mock.calls[0]![0])).toEqual(read);
    expect(receipts.through).toHaveBeenCalledWith(f.observation.tick);
    expect(receipts.committed).toHaveBeenCalledWith([effect]);
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("H-04 installs the accepted child command binding immediately after native dispatch", () => {
    const f = createAiProductionPolicyFixture(), controller = controllerWithoutConstructor();
    const intent = { ...baseIntent, kind: "assign_gatherers", planId: "plan:child", actorIds: ["worker"],
      sourceActorId: "tree", resourceType: ResourceType.Wood } satisfies AiIntent;
    const child = { planId: "plan:child" as const, expectedEvidenceKinds: ["income_delivered" as const],
      lastUsefulProgress: null, milestoneDeadline: aiDeadline(100), blockerId: null, recoveryEpisodeIds: [] };
    const parent = { ...child, planId: "plan:parent" as const, evidenceBinding: { childPlanId: child.planId,
      actorId: "worker", sourceId: "tree", resourceType: ResourceType.Wood } };
    const state = { ...f.state, progress: [parent, child] };
    const original = new PureAiBrain(f.profile, []).step(f.observation, state, []);
    const receipts = { sync: jest.fn(), through: jest.fn(() => []), committed: jest.fn(), dispose: jest.fn() };
    const outcome = { kind: "dispatched" as const, tick: 20, identity: { matchId: "match", playerNumber: 1,
      authorityEpoch: 0, sequence: 1, commandId: "command:original", intentId: intent.intentId, effectId: intent.effectId } };
    let dispatched = false;
    Reflect.set(controller, "childIncome", receipts);
    Reflect.set(controller, "scene", { events: { listenerCount: () => 0 } });
    Reflect.set(controller, "player", { playerNumber: 1 });
    Reflect.set(controller, "profile", f.profile);
    Reflect.set(controller, "brainState", state);
    Reflect.set(controller, "brainDebugHistory", []);
    Reflect.set(controller, "pureBrain", { step: () => ({ ...original, acceptedIntents: [intent] }) });
    Reflect.set(controller, "playerAiControllerAgent", {
      getCommittedObservation: () => f.observation, getCommittedCapabilityCatalog: () => f.catalog
    });
    Reflect.set(controller, "getBrainCommandBridgeSnapshot", () => ({ authority: f.state.authority,
      outcomes: dispatched ? [outcome] : [] }));
    Reflect.set(controller, "dispatchAcceptedIntents", () => { dispatched = true; });
    (controller as unknown as { stepPureBrain(): void }).stepPureBrain();
    expect(controller.getBrainState()?.progress.find((entry) => entry.planId === "plan:parent")?.evidenceBinding)
      .toMatchObject({ commandId: "command:original",
      receiptId: "receipt:income:command:original" });
    expect(receipts.sync).toHaveBeenLastCalledWith(expect.objectContaining({ progress: expect.arrayContaining([
      expect.objectContaining({ planId: "plan:parent", evidenceBinding: expect.objectContaining({ commandId: "command:original" }) })
    ]) }));
  });

  it("H-04 preserves an unconsumed receipt that arrives at the same tick during dispatch", () => {
    const receipts = new AiChildIncomeObservation(() => 1, () => undefined, () => 20);
    const effect = (receiptId: string) => ({ parentPlanId: "plan:parent", childPlanId: "plan:child", playerNumber: 1,
      evidence: { kind: "income_delivered", tick: 20, amount: 1, sourceId: "tree", receiptId } });
    const original = effect("receipt:before"), later = effect("receipt:during");
    Reflect.set(receipts, "effects", [original]);
    const consumed = receipts.through(20);
    Reflect.set(receipts, "effects", [original, later]);
    receipts.committed(consumed);
    expect(receipts.through(20)).toEqual([later]);
    receipts.dispose();
  });

  it("cannot reactivate a disposed controller through late host toggles, restore or queued steps", async () => {
    const controller = controllerWithoutConstructor();
    const reconciliation = { destroy: jest.fn() },
      off = jest.fn(),
      unsubscribe = jest.fn();
    const shutdown = new Subject<void>();
    Reflect.set(controller, "scene", { events: { off }, onShutdown: shutdown.asObservable() });
    Reflect.set(controller, "player", { playerNumber: 1 });
    Reflect.set(controller, "commandReconciliation", reconciliation);
    Reflect.set(controller, "tickSubscription", { unsubscribe });
    Reflect.set(controller, "brainDebugHistory", []);
    Reflect.set(controller, "authorityActive", true);
    Reflect.set(controller, "stepQueued", true);
    const step = jest.fn();
    Reflect.set(controller, "stepDecisionPlanner", step);
    const lifecycle = controller as unknown as { bindSceneShutdown(): void; runScheduledStep(): Promise<void> };
    lifecycle.bindSceneShutdown();
    shutdown.next();
    shutdown.next();
    controller.setAuthorityActive(true);
    controller.setEnabled(true);
    await lifecycle.runScheduledStep();
    expect(step).not.toHaveBeenCalled();
    expect(reconciliation.destroy).toHaveBeenCalledTimes(1);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(shutdown.observers).toHaveLength(0);
    expect(Reflect.get(controller, "stepQueued")).toBe(false);
    expect(() => controller.setBrainState({})).toThrow("ai_controller_disposed");
    expect(() => controller.setSaveState({} as Parameters<PlayerAiController["setSaveState"]>[0])).toThrow(
      "ai_controller_disposed"
    );
  });

  it("binds the actual committed read before reconciliation even when the pure step throws", () => {
    const controller = controllerWithoutConstructor();
    const observation = {
      schemaVersion: 1,
      generation: 7,
      tick: 0,
      playerNumber: 1,
      faction: FactionType.Tivara,
      actors: [],
      resources: [],
      accessProducts: [],
      effects: [],
      modeGoals: [],
      researchCandidates: [],
      threatSummary: {
        observedTick: 0,
        visibleEnemyActorIds: [],
        rememberedEnemyActorIds: [],
        observedCapabilityFamilies: []
      }
    } satisfies AiObservation;
    const read = { captureEpoch: 1, lossEpoch: 0, sequence: 2, playerNumber: 1, generation: 7 };
    rememberAiResourceInputRead(observation, read);
    const scene = {} as Phaser.Scene,
      order: string[] = [];
    Reflect.set(controller, "scene", scene);
    Reflect.set(controller, "player", { playerNumber: 1 });
    Reflect.set(controller, "playerAiControllerAgent", { getCommittedObservation: () => observation });
    Reflect.set(controller, "getBrainCommandBridgeSnapshot", () => undefined);
    Reflect.set(controller, "brainState", { playerNumber: 1, progress: [] });
    Reflect.set(controller, "pureBrain", {
      step: (input: AiObservation) => {
        order.push("reconcile");
        expect(input).toBe(observation);
        throw new Error("pure_failed");
      }
    });
    const release = installAiResourceInputObserver(scene, {
      begin: () => undefined,
      fence: (player, reason, incoming) => {
        order.push("close_previous");
        expect(player).toBe(1);
        expect(reason).toBe("controller_decision_started");
        expect(incoming).toEqual(read);
      }
    });
    try {
      expect(() => (controller as unknown as { stepPureBrain(): void }).stepPureBrain()).toThrow("pure_failed");
      expect(order).toEqual(["close_previous", "reconcile"]);
    } finally {
      release();
    }
  });

  it("publishes disable/authority/replacement fences before changing controller policy or attempting migration", () => {
    const controller = controllerWithoutConstructor();
    const scene = {} as Phaser.Scene,
      policy = { campaignAiEnabled: true };
    Reflect.set(controller, "scene", scene);
    Reflect.set(controller, "player", { playerNumber: 1, playerController: { data: { playerDefinition: policy } } });
    Reflect.set(controller, "authorityActive", true);
    const reasons: string[] = [];
    const before: unknown[] = [];
    const release = installAiResourceInputObserver(scene, {
      begin: () => undefined,
      fence: (_player, reason) => {
        reasons.push(reason);
        if (reason === "controller_disabled") before.push(policy.campaignAiEnabled);
        if (reason === "controller_authority_lost") before.push(Reflect.get(controller, "authorityActive"));
      }
    });
    controller.setEnabled(false);
    controller.setAuthorityActive(false);
    Reflect.set(controller, "getBrainMigrationContext", () => undefined);
    expect(() => controller.setBrainState({})).toThrow("ai_brain_identity_unavailable");
    expect(reasons).toEqual(["controller_disabled", "controller_authority_lost", "controller_brain_replaced"]);
    expect(before).toEqual([true, true]);
    release();
  });

  it("runs only the pure planner when the skirmish brain is available", () => {
    const controller = controllerWithoutConstructor();
    const pureStep = jest.fn();
    const legacyStep = jest.fn();
    Reflect.set(controller, "pureBrain", {});
    Reflect.set(controller, "stepPureBrain", pureStep);
    Reflect.set(controller, "behaviourTree", { step: legacyStep });
    Reflect.set(controller, "telemetry", { withSpan: (_name: string, action: () => void) => action() });

    invokeDecisionPlanner(controller);

    expect(pureStep).toHaveBeenCalledTimes(1);
    expect(legacyStep).not.toHaveBeenCalled();
  });

  it("fails visibly without issuing legacy commands when no pure brain is available", () => {
    const controller = controllerWithoutConstructor();
    const pureStep = jest.fn();
    const legacyStep = jest.fn();
    Reflect.set(controller, "pureBrain", undefined);
    Reflect.set(controller, "stepPureBrain", pureStep);
    Reflect.set(controller, "behaviourTree", { step: legacyStep });
    Reflect.set(controller, "telemetry", { withSpan: (_name: string, action: () => void) => action() });

    expect(() => invokeDecisionPlanner(controller)).toThrow("ai_pure_brain_unavailable");

    expect(pureStep).not.toHaveBeenCalled();
    expect(legacyStep).not.toHaveBeenCalled();
  });

  it("fences a demoted host before planning or dispatch without changing the saved AI policy", () => {
    const controller = controllerWithoutConstructor();
    const pureStep = jest.fn();
    const policy = { campaignAiEnabled: true };
    Reflect.set(controller, "pureBrain", {});
    Reflect.set(controller, "stepPureBrain", pureStep);
    Reflect.set(controller, "telemetry", { withSpan: (_name: string, action: () => void) => action() });
    Reflect.set(controller, "player", { playerNumber: 1, playerController: { data: { playerDefinition: policy } } });
    Reflect.set(controller, "scene", { events: { listenerCount: () => 0 } });
    Reflect.set(controller, "stepQueued", true);

    controller.setAuthorityActive(false);
    invokeDecisionPlanner(controller);
    invokeDispatch(controller, [{ ...baseIntent, kind: "stop", actorIds: ["worker"] } as AiIntent]);
    expect(pureStep).not.toHaveBeenCalled();
    expect(getSceneService).not.toHaveBeenCalled();
    expect(policy.campaignAiEnabled).toBe(true);
    expect(Reflect.get(controller, "stepQueued")).toBe(false);

    controller.setAuthorityActive(true);
    invokeDecisionPlanner(controller);
    expect(pureStep).toHaveBeenCalledTimes(1);
  });

  it("dispatches gather, tend and stop intents through shared command authority", () => {
    const actors = new Map([
      ["worker", {}],
      ["source", {}],
      ["field", {}]
    ]);
    const actorIndex = {
      getActorById: (actorId: string) => actors.get(actorId),
      getActorsByIds: (actorIds: readonly string[]) => actorIds.map((actorId) => actors.get(actorId)).filter(Boolean)
    };
    const dispatchAi = jest.fn();
    jest.mocked(getSceneService).mockImplementation((_scene, service) => {
      if (service === ActorIndexSystem) return actorIndex as never;
      if (service === CommandBusService) return { dispatchAi } as never;
      return undefined;
    });
    const controller = controllerWithoutConstructor();
    Reflect.set(controller, "scene", { events: { listenerCount: () => 0 } });
    Reflect.set(controller, "player", { playerNumber: 1 });

    invokeDispatch(controller, [
      {
        ...baseIntent,
        kind: "assign_gatherers",
        actorIds: ["worker"],
        resourceType: ResourceType.Wood,
        sourceActorId: "source"
      },
      {
        ...baseIntent,
        intentId: "intent:tend",
        effectId: "effect:tend",
        kind: "tend",
        actorIds: ["worker"],
        targetActorId: "field"
      },
      {
        ...baseIntent,
        intentId: "intent:stop",
        effectId: "effect:stop",
        kind: "stop",
        actorIds: ["worker"]
      }
    ] as AiIntent[]);

    expect(dispatchAi).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        type: "ACTOR_ACTION",
        orderType: OrderType.Gather,
        actorIds: ["worker"],
        targetObjectIds: ["source"]
      }),
      expect.any(Object)
    );
    expect(dispatchAi).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ orderType: OrderType.Gather, targetObjectIds: ["field"] }),
      expect.any(Object)
    );
    expect(dispatchAi).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ type: "STOP", actorIds: ["worker"] }),
      expect.any(Object)
    );
  });
});

function invokeDecisionPlanner(controller: PlayerAiController): void {
  (controller as unknown as { stepDecisionPlanner(): void }).stepDecisionPlanner();
}

function invokeDispatch(controller: PlayerAiController, intents: readonly AiIntent[]): void {
  (controller as unknown as { dispatchAcceptedIntents(values: readonly AiIntent[]): void }).dispatchAcceptedIntents(
    intents
  );
}
