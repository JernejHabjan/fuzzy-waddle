import Phaser from "phaser";
import { Subject } from "rxjs";
import {
  FactionType,
  ObjectNames,
  ProbableWaffleAiDifficulty,
  ResearchType,
  ResourceType,
  type GameCommand,
  type GameCommandExecution
} from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
import { researchDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-definitions";
import { createAiBrainState } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/brain/state/create-ai-brain-state";
import type { AiCapabilityCatalog } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/observation/ai-capability-catalog";
import type { AiObservation } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/observation/ai-observation";
import { AiAdaptationManager } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/adaptation/ai-adaptation-manager";
import { createAiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-profile-defaults";
import {
  createAiTestObservation,
  createAiTestOwnedActor,
  requireAiTestEntry
} from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";
import { getActorComponent } from "../../../../data/actor-component";
import { emitResource, getCommunicator, getPlayer, isSnapshotApplyInProgress } from "../../../../data/scene-data";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { CommandBusService } from "../../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../../world/services/simulation-tick.service";
import { TechTreeService } from "../../../../data/tech-tree/tech-tree.service";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { ProductionComponent } from "../../../../entity/components/production/production-component";
import { ResearchComponent } from "../../../../entity/components/research/research-component";
import { QueueComponent } from "../../../../entity/components/queue/queue-component";
import { QueueCommandSystem } from "../../../../entity/systems/queue-command.system";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/scene-data", () => ({
  emitResource: jest.fn(),
  getCommunicator: jest.fn(),
  getPlayer: jest.fn(),
  isSnapshotApplyInProgress: jest.fn()
}));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({
  onObjectReady: (_actor: unknown, callback: () => void, context: unknown) => callback.call(context),
  isGameObjectActiveInActiveScene: () => true
}));
jest.mock("../../../../prefabs/buildings/misc/RallyPoint", () => ({
  __esModule: true,
  default: jest.fn(() => ({ init: jest.fn(), reset: jest.fn(), destroy: jest.fn() }))
}));

const spawnedActors: { actorId: string; actorName: ObjectNames; commandId?: string }[] = [];

jest.mock("../../../../entity/components/production/production-spawner", () => ({
  spawnProductionActor: jest.fn((_producer, item, _rally, _nav, _owner, queueItem) => {
    const commandId = queueItem?.commandContext?.execution?.commandId;
    const actorId = `spawned:${commandId ?? item.actorName}:${spawnedActors.length + 1}`;
    spawnedActors.push({ actorId, actorName: item.actorName, commandId });
    return actorId;
  })
}));
jest.mock("../../../../prefabs/definitions/actor-definitions", () => ({
  getPwActorDefinition: () => ({
    components: {
      productionCost: {
        costType: PaymentType.PayImmediately,
        productionTime: 1000,
        refundFactor: 0.5,
        resources: { wood: 40 }
      },
      info: { smallImage: { key: "units", frame: "slingshot" } }
    }
  })
}));

const catalog: AiCapabilityCatalog = {
  schemaVersion: 1,
  generation: 1,
  unsupported: [],
  entries: [
    {
      capabilityId: "producer",
      family: "producer",
      sourceObjectName: ObjectNames.AnkGuard,
      effectiveLevel: 1,
      movementDomains: [],
      targetDomains: [],
      produces: [ObjectNames.TivaraSlingshotFemale, ObjectNames.TivaraMacemanMale],
      constructs: [],
      researches: [ResearchType.TivaraMacemanUpgradeLevel2],
      gathers: [],
      housingCapacity: null,
      housingCost: null,
      cargoCapacity: null
    },
    {
      capabilityId: "counter",
      family: "ranged",
      sourceObjectName: ObjectNames.TivaraSlingshotFemale,
      effectiveLevel: 1,
      movementDomains: ["ground"],
      targetDomains: ["ground", "air"],
      produces: [],
      constructs: [],
      researches: [],
      gathers: [],
      housingCapacity: null,
      housingCost: 1,
      cargoCapacity: null,
      constructionProfile: {
        resourceCost: { [ResourceType.Wood]: 40 },
        footprintRadiusTiles: 0,
        visionRange: 8,
        navigableHeight: null,
        enterHeight: null,
        exitHeight: null
      }
    }
  ]
};

function execution(commandId: string, sequence: number): GameCommandExecution {
  return { schemaVersion: 1, commandId, commitmentKey: commandId, source: "ai", authorityEpoch: 1, sequence };
}

function setupProducer() {
  jest.clearAllMocks();
  spawnedActors.length = 0;
  const commands = new Subject<GameCommand>();
  const tick$ = new Subject<number>();
  const ticks = { tick$, currentTick: 0 };
  const changes = new Subject();
  const money: Record<ResourceType, number> = { food: 1000, wood: 1000, stone: 1000, minerals: 1000 };
  const scene = { events: new Phaser.Events.EventEmitter(), sys: { isActive: () => true } } as unknown as Phaser.Scene;
  const actor = Object.assign(new Phaser.Events.EventEmitter(), {
    scene,
    name: ObjectNames.AnkGuard,
    active: true
  }) as unknown as Phaser.GameObjects.GameObject;
  const reportOutcome = jest.fn();
  const reportPersistedOutcome = jest.fn();
  const techTree = { isContentAllowed: () => true, isResearched: () => false };
  jest.mocked(getSceneService).mockImplementation((_scene, service) => {
    if (service === CommandBusService) return { command$: commands, reportOutcome, reportPersistedOutcome } as never;
    if (service === SimulationTickService) return ticks as never;
    if (service === TechTreeService) return techTree as never;
    return undefined;
  });
  const queue = new QueueComponent(actor, { queueCount: 1, capacityPerQueue: 5 });
  let production: ProductionComponent | undefined;
  let research: ResearchComponent | undefined;
  jest.mocked(getActorComponent).mockImplementation((_actor, component) => {
    if (component === QueueComponent) return queue as never;
    if (component === ProductionComponent) return production as never;
    if (component === ResearchComponent) return research as never;
    if (component === OwnerComponent) return { getOwner: () => 2 } as never;
    if (component === IdComponent) return { id: "producer" } as never;
    return undefined;
  });
  production = new ProductionComponent(actor, {
    availableProduceActors: [ObjectNames.TivaraSlingshotFemale, ObjectNames.TivaraMacemanMale]
  });
  research = new ResearchComponent(actor, {
    availableResearch: [ResearchType.TivaraMacemanUpgradeLevel2]
  });
  new QueueCommandSystem(actor);
  jest.mocked(getPlayer).mockReturnValue({
    getResources: () => money,
    canPayAllResources: (price: Partial<Record<ResourceType, number>>) =>
      Object.values(ResourceType).every((type) => money[type] >= (price[type] ?? 0))
  } as never);
  jest.mocked(getCommunicator).mockReturnValue({ playerChanged: { on: changes } } as never);
  jest.mocked(isSnapshotApplyInProgress).mockReturnValue(false);
  jest.mocked(emitResource).mockImplementation((_scene, action, amounts) => {
    for (const type of Object.values(ResourceType)) {
      money[type] += (action === "resource.added" ? 1 : -1) * (amounts[type] ?? 0);
    }
  });
  return {
    actor,
    queue,
    commands,
    money,
    reportOutcome,
    reportPersistedOutcome,
    step: (tick: number) => {
      ticks.currentTick = tick;
      tick$.next(tick);
    }
  };
}

function researchWorld(tick: number, threatened: boolean, queue: QueueComponent): AiObservation {
  const base = createAiTestObservation();
  const producer = {
    ...createAiTestOwnedActor("producer"),
    objectName: ObjectNames.AnkGuard,
    queue: {
      status: "known" as const,
      observedTick: tick,
      value: {
        capacity: 5,
        occupied: queue.allItems.length,
        itemIds: queue.allItems.map((_, index) => `q-${index}`),
        items: queue.allItems.map((item, index) => ({
          itemId: `q-${index}`,
          kind: item.researchData ? ("research" as const) : ("production" as const),
          objectName: item.productionData?.actorName ?? null,
          researchType: item.researchData ?? null
        }))
      }
    }
  };
  const beneficiaries = Array.from({ length: 4 }, (_, index) => ({
    ...createAiTestOwnedActor(`maceman-${index}`),
    objectName: ObjectNames.TivaraMacemanMale
  }));
  const enemy = threatened
    ? [
        {
          ...createAiTestOwnedActor("raider-1"),
          owner: 1,
          relation: "enemy" as const,
          visibility: "visible" as const,
          observedTick: tick,
          evidenceId: "evidence:raider-1" as const
        }
      ]
    : [];
  const def = researchDefinitions[ResearchType.TivaraMacemanUpgradeLevel2];
  return {
    ...base,
    tick,
    actors: [producer, ...beneficiaries, ...enemy],
    resources: base.resources.map((resource) => ({ ...resource, stockpile: 1000 })),
    researchCandidates: [
      {
        producerId: "producer",
        researchType: ResearchType.TivaraMacemanUpgradeLevel2,
        cost: def.cost,
        durationTicks: 20,
        refundPermille: 500,
        benefit: {
          kind: "unit_level",
          targetObjectName: ObjectNames.TivaraMacemanMale,
          targetLevel: 2,
          spellType: null
        }
      }
    ],
    threatSummary: {
      observedTick: tick,
      visibleEnemyActorIds: enemy.map((actor) => actor.actorId),
      rememberedEnemyActorIds: [],
      observedCapabilityFamilies: enemy.length ? ["attack"] : []
    }
  };
}

function flyerWorld(tick: number, visibility: "visible" | "last_seen", queue: QueueComponent): AiObservation {
  const base = createAiTestObservation();
  const producer = {
    ...createAiTestOwnedActor("producer"),
    objectName: ObjectNames.AnkGuard,
    queue: {
      status: "known" as const,
      observedTick: tick,
      value: {
        capacity: 5,
        occupied: queue.allItems.length,
        itemIds: queue.allItems.map((_, index) => `q-${index}`),
        items: queue.allItems.map((item, index) => ({
          itemId: `q-${index}`,
          kind: "production" as const,
          objectName: item.productionData?.actorName ?? null,
          researchType: null
        }))
      }
    }
  };
  const flyers = Array.from({ length: 4 }, (_, index) => ({
    ...createAiTestOwnedActor(`flyer-${index}`),
    owner: 1,
    relation: "enemy" as const,
    visibility,
    observedTick: visibility === "visible" ? tick : 4,
    evidenceId: `evidence:flyer-${index}` as const,
    capabilities: [
      {
        id: `flyer-${index}:air`,
        family: "attack",
        level: 1,
        domains: ["air" as const],
        targetDomains: ["ground" as const],
        capacity: { status: "known" as const, value: 0, observedTick: tick }
      }
    ]
  }));
  return {
    ...base,
    tick,
    actors: [producer, ...flyers],
    resources: base.resources.map((resource) => ({ ...resource, stockpile: 1000 })),
    threatSummary: {
      observedTick: tick,
      visibleEnemyActorIds: visibility === "visible" ? flyers.map((actor) => actor.actorId) : [],
      rememberedEnemyActorIds: visibility === "last_seen" ? flyers.map((actor) => actor.actorId) : [],
      observedCapabilityFamilies: ["attack"]
    }
  };
}

describe("technology stateful native component integrations", () => {
  it("TECH-02: defers research under visible threat and links the resumed AI intent to one paid native enqueue", () => {
    const f = setupProducer();
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const manager = new AiAdaptationManager(profile, () => catalog);
    let state = createAiBrainState({
      playerNumber: 2,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "opening:2:balanced"
    });

    // Decision 1 (threat visible): zero research spend, empty native queue.
    const threatened = manager.propose(researchWorld(2, true, f.queue), state);
    expect(threatened.intents.some((intent) => intent.kind === "research")).toBe(false);
    expect(threatened.reasons).toContain("research:survival_threat");
    expect(emitResource).not.toHaveBeenCalled();
    expect(f.queue.allItems).toHaveLength(0);
    if (threatened.statePatch?.adaptation) {
      state = {
        ...state,
        scheduler: { ...state.scheduler, decisionSequence: state.scheduler.decisionSequence + 1 },
        economyProduction: { ...state.economyProduction, adaptation: threatened.statePatch.adaptation }
      };
    }

    // Decision 2 (threat cleared, same brain + same producer): one AI research intent -> one paid native enqueue.
    const quiet = manager.propose(researchWorld(4, false, f.queue), state);
    const researchIntent = quiet.intents.find((intent) => intent.kind === "research");
    expect(researchIntent).toBeDefined();
    if (!researchIntent || researchIntent.kind !== "research") throw new Error("expected_research_intent");

    const commandId = researchIntent.effectId.replace(/^effect:/, "");
    f.commands.next({
      type: "RESEARCH",
      tick: 4,
      playerNumber: 2,
      actorIds: [researchIntent.producerId],
      researchType: researchIntent.researchType,
      execution: execution(commandId, 1)
    });
    expect(f.queue.allItems).toHaveLength(1);
    const queued = requireAiTestEntry(f.queue.allItems, 0);
    expect(queued.researchData).toBe(ResearchType.TivaraMacemanUpgradeLevel2);
    expect(queued.commandContext?.execution.commandId).toBe(commandId);
    expect(emitResource).toHaveBeenCalledTimes(1);

    // Decision 3 while research is already pending: no duplicate payment or second enqueue.
    state = {
      ...state,
      scheduler: { ...state.scheduler, decisionSequence: state.scheduler.decisionSequence + 1 },
      reservations: [
        ...state.reservations,
        {
          claimId: researchIntent.claims[0]!.claimId,
          subjectKey: `effect:${researchIntent.effectId}`,
          ownerPlanId: state.opening.plan.planId,
          state: { kind: "dispatched", commandId },
          prerequisites: [],
          createdTick: 4
        }
      ],
      economyProduction: {
        ...state.economyProduction,
        adaptation: quiet.statePatch?.adaptation ?? state.economyProduction.adaptation
      }
    };
    const followUp = manager.propose(researchWorld(6, false, f.queue), state);
    expect(followUp.intents.some((intent) => intent.kind === "research")).toBe(false);
    expect(followUp.reasons).toContain("research:already_pending");
    expect(emitResource).toHaveBeenCalledTimes(1);
    f.actor.emit(Phaser.GameObjects.Events.DESTROY);
  });

  it("TECH-05: expires withdrawn flyer evidence at the real TTL boundary without cancelling paid counters and completes native output", () => {
    const f = setupProducer();
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const manager = new AiAdaptationManager(profile, () => catalog);
    let state = createAiBrainState({
      playerNumber: 2,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "opening:2:balanced"
    });
    const applyPatch = (
      proposal: ReturnType<AiAdaptationManager["propose"]>
    ): typeof state => ({
      ...state,
      scheduler: { ...state.scheduler, decisionSequence: state.scheduler.decisionSequence + 1 },
      economyProduction: {
        ...state.economyProduction,
        adaptation: proposal.statePatch?.adaptation ?? state.economyProduction.adaptation
      }
    });

    // Two visible evaluations confirm four distinct flyers (desired anti_air = 4).
    state = applyPatch(manager.propose(flyerWorld(2, "visible", f.queue), state));
    const confirmed = manager.propose(flyerWorld(4, "visible", f.queue), state);
    expect(confirmed.statePatch?.adaptation?.activeRoleTargets).toContainEqual(
      expect.objectContaining({ role: "anti_air", desired: 4 })
    );
    state = applyPatch(confirmed);

    // Enqueue one real paid counter item on the native producer queue (1000ms = 20 ticks).
    f.commands.next({
      type: "PRODUCTION",
      tick: 4,
      playerNumber: 2,
      actorIds: ["producer"],
      actorName: ObjectNames.TivaraSlingshotFemale,
      execution: execution("tech05-paid-counter", 1)
    });
    expect(f.queue.allItems).toHaveLength(1);
    const paidItem = requireAiTestEntry(f.queue.allItems, 0);

    // Controlled clock: examine +200 (confidencePermille = 500) and +201 (confidencePermille = 499) after withdrawal at tick 4.
    const at200 = manager.propose(flyerWorld(204, "last_seen", f.queue), state);
    expect(at200.statePatch?.adaptation?.evidence.every((entry) => entry.confidencePermille === 500)).toBe(true);
    expect(at200.intents.some((intent) => intent.kind === "produce" || intent.kind === "cancel")).toBe(false);
    expect(f.queue.allItems).toEqual([paidItem]);

    const at201 = manager.propose(flyerWorld(205, "last_seen", f.queue), state);
    expect(at201.statePatch?.adaptation?.evidence.every((entry) => entry.confidencePermille === 499)).toBe(true);
    expect(at201.intents.some((intent) => intent.kind === "produce" || intent.kind === "cancel")).toBe(false);
    expect(f.queue.allItems).toEqual([paidItem]);

    // At +700 (tick 704), decayed confidence reaches 0 and memory evicts without touching the paid queue.
    const evicted = manager.propose(flyerWorld(704, "last_seen", f.queue), state);
    expect(evicted.statePatch?.adaptation?.evidence).toEqual([]);
    expect(evicted.intents.some((intent) => intent.kind === "produce" || intent.kind === "cancel")).toBe(false);
    expect(f.queue.allItems).toEqual([paidItem]);

    // Drive the single 20-tick paid job through native completion; zero cancel events, one created actor output.
    for (let tick = 1; tick <= 21; tick += 1) {
      f.step(tick);
    }
    expect(f.queue.allItems).toEqual([]);
    expect(spawnedActors).toHaveLength(1);
    expect(spawnedActors[0]).toMatchObject({
      actorName: ObjectNames.TivaraSlingshotFemale,
      commandId: "tech05-paid-counter"
    });
    expect(f.reportPersistedOutcome).toHaveBeenCalledWith(
      expect.objectContaining({
        commandId: "tech05-paid-counter",
        kind: "completed",
        worldLinkIds: [spawnedActors[0]!.actorId]
      })
    );
    expect(f.reportOutcome).not.toHaveBeenCalledWith(expect.anything(), "cancelled", expect.anything());
    f.actor.emit(Phaser.GameObjects.Events.DESTROY);
  });
});
