import {
  FactionType,
  ObjectNames,
  ProbableWaffleAiDifficulty,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiBrainState } from "../../../brain/state/create-ai-brain-state";
import type { AiCapabilityCatalog } from "../../../contracts/observation/ai-capability-catalog";
import type { AiObservation } from "../../../contracts/observation/ai-observation";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { createAiTestObservation, createAiTestOwnedActor } from "../../../testing/fixtures/coordination/ai-test-fixtures";
import { AiAdaptationManager } from "../ai-adaptation-manager";

const catalog: AiCapabilityCatalog = {
  schemaVersion: 1,
  generation: 1,
  unsupported: [],
  entries: [
    {
      capabilityId: "producer",
      family: "producer",
      sourceObjectName: ObjectNames.Sandhold,
      effectiveLevel: 1,
      movementDomains: [],
      targetDomains: [],
      produces: [ObjectNames.TivaraSlingshotFemale],
      constructs: [],
      researches: [],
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

function world(tick: number, queuedItemCount: number): AiObservation {
  const base = createAiTestObservation();
  const main = {
    ...createAiTestOwnedActor("main"),
    objectName: ObjectNames.Sandhold,
    queue: {
      status: "known" as const,
      observedTick: tick,
      value: {
        capacity: 4,
        occupied: queuedItemCount,
        itemIds: Array.from({ length: queuedItemCount }, (_, index) => `queued-${index}`),
        items: Array.from({ length: queuedItemCount }, (_, index) => ({
          itemId: `queued-${index}`,
          kind: "production" as const,
          objectName: ObjectNames.TivaraSlingshotFemale,
          researchType: null
        }))
      }
    }
  };
  const flyers = ["flyer-a", "flyer-b"].map((actorId) => ({
    ...createAiTestOwnedActor(actorId),
    owner: 2,
    relation: "enemy" as const,
    visibility: "visible" as const,
    observedTick: tick,
    evidenceId: `evidence:${actorId}` as const,
    capabilities: [
      {
        id: `${actorId}:air`,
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
    actors: [main, ...flyers],
    threatSummary: {
      observedTick: tick,
      visibleEnemyActorIds: flyers.map((flyer) => flyer.actorId),
      rememberedEnemyActorIds: [],
      observedCapabilityFamilies: ["attack"]
    }
  };
}

describe("adaptation queue commitments", () => {
  it("C-01 retains an older queued unit while both factions propose a compatible air counter", () => {
    for (const [faction, producer, oldUnit, counter] of [
      [FactionType.Tivara, ObjectNames.AnkGuard, ObjectNames.TivaraMacemanMale, ObjectNames.TivaraSlingshotFemale],
      [FactionType.Skaduwee, ObjectNames.InfantryInn, ObjectNames.SkaduweeWarriorMale, ObjectNames.SkaduweeRangedFemale]
    ] as const) {
      const localCatalog: AiCapabilityCatalog = { ...catalog, entries: catalog.entries.map((entry) =>
        entry.capabilityId === "producer"
          ? { ...entry, sourceObjectName: producer, produces: [counter] }
          : { ...entry, sourceObjectName: counter }
      ) };
      const localWorld = (tick: number): AiObservation => {
        const base = world(tick, 1);
        return { ...base, faction, actors: base.actors.map((member) => member.actorId !== "main" ? member : {
          ...member, objectName: producer, queue: { status: "known" as const, observedTick: tick, value: {
            capacity: 4, occupied: 1, itemIds: ["old-paid"], items: [{
              itemId: "old-paid", kind: "production" as const, objectName: oldUnit, researchType: null
            }]
          } }
        }) };
      };
      const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
      const initial = createAiBrainState({ playerNumber: 1, faction, profile, tick: 0, archetypeId: "opening:1:balanced" });
      const manager = new AiAdaptationManager(profile, () => localCatalog);
      const first = manager.propose(localWorld(100), initial);
      if (!first.statePatch?.adaptation) throw new Error("adaptation_patch_missing");
      const selectedWorld = localWorld(140);
      const result = manager.propose(selectedWorld, {
        ...initial, economyProduction: { ...initial.economyProduction, adaptation: first.statePatch.adaptation }
      });
      expect(result.intents).toContainEqual(expect.objectContaining({ kind: "produce", objectName: counter }));
      expect(result.intents.some((intent) => intent.kind === "cancel")).toBe(false);
      expect(selectedWorld.actors.find((member) => member.actorId === "main")?.queue).toMatchObject({
        status: "known", value: { itemIds: ["old-paid"] }
      });
    }
  });

  it.each(["gone", "last_seen"] as const)(
    "stops requesting counters when a confirmed air threat is %s without cancelling paid units",
    (visibility) => {
      const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
      const manager = new AiAdaptationManager(profile, () => catalog);
      const initial = createAiBrainState({
        playerNumber: 1,
        faction: FactionType.Tivara,
        profile,
        tick: 0,
        archetypeId: "opening:1:balanced"
      });
      const first = manager.propose(world(100, 0), initial);
      const stateAfter = (state: typeof initial, adaptation: NonNullable<typeof first.statePatch>["adaptation"]) => {
        if (!adaptation) throw new Error("adaptation_patch_missing");
        return { ...state, economyProduction: { ...state.economyProduction, adaptation } };
      };
      const confirmed = manager.propose(world(140, 1), stateAfter(initial, first.statePatch?.adaptation));
      expect(confirmed.statePatch?.adaptationDemands).toContainEqual(
        expect.objectContaining({ demandId: "demand:adapt:anti_air", desired: 2, queuedIds: ["queued-0"] })
      );
      const nextWorld = world(180, 1);
      const quietWorld: AiObservation = {
        ...nextWorld,
        actors: nextWorld.actors.flatMap((actor) =>
          actor.relation !== "enemy" ? [actor] : visibility === "last_seen" ? [{ ...actor, visibility }] : []
        ),
        threatSummary: {
          ...nextWorld.threatSummary,
          visibleEnemyActorIds: [],
          rememberedEnemyActorIds: visibility === "last_seen" ? ["flyer-a", "flyer-b"] : []
        }
      };
      const quiet = manager.propose(quietWorld, stateAfter(initial, confirmed.statePatch?.adaptation));
      expect(quiet.intents.some((intent) => intent.kind === "produce" || intent.kind === "cancel")).toBe(false);
      expect(quiet.statePatch?.adaptation?.activeRoleTargets.some((target) => target.role === "anti_air")).toBe(false);
      expect(quietWorld.actors[0]?.queue).toMatchObject({ status: "known", value: { itemIds: ["queued-0"] } });
    }
  );

  it("PRO-07 / TECH-05: counts queued counters without redundant production or cancellation loops", () => {
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const manager = new AiAdaptationManager(profile, () => catalog);
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "opening:1:balanced"
    });
    const first = manager.propose(world(100, 0), initial);
    const adaptation = first.statePatch?.adaptation;
    if (!adaptation) throw new Error("first adaptation patch missing");
    const confirmedState = { ...initial, economyProduction: { ...initial.economyProduction, adaptation } };
    const fullyQueued = manager.propose(world(140, 2), confirmedState);
    expect(fullyQueued.statePatch?.adaptationDemands).toContainEqual(
      expect.objectContaining({
        demandId: "demand:adapt:anti_air",
        desired: 2,
        queuedIds: ["queued-0", "queued-1"]
      })
    );
    expect(fullyQueued.intents.some((intent) => intent.kind === "produce" || intent.kind === "cancel")).toBe(false);
    for (let decision = 0; decision < 100; decision++) {
      const held = manager.propose(world(140 + decision, 2), confirmedState);
      expect(held.intents.some((intent) => intent.kind === "produce" || intent.kind === "cancel")).toBe(false);
    }
    const oneQueued = manager.propose(world(140, 1), confirmedState);
    expect(oneQueued.intents).toContainEqual(
      expect.objectContaining({
        kind: "produce",
        objectName: ObjectNames.TivaraSlingshotFemale
      })
    );
    const admitted = oneQueued.statePatch?.adaptation;
    if (!admitted) throw new Error("admitted_adaptation_missing");
    const withinCooldown = manager.propose(world(160, 1), {
      ...confirmedState,
      economyProduction: { ...confirmedState.economyProduction, adaptation: admitted }
    });
    expect(withinCooldown.intents).toContainEqual(
      expect.objectContaining({
        kind: "produce",
        objectName: ObjectNames.TivaraSlingshotFemale
      })
    );
    expect(withinCooldown.statePatch?.adaptation?.lastTransitionTick).toBe(140);
  });
});
