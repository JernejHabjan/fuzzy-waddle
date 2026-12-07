import { FactionType, ObjectNames, ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiBrainState } from "../../../../brain/state/create-ai-brain-state";
import { aiTransportReleasedClaimIds } from "../../../../brain/arbitration/ai-transport-released-claims";
import { proposeAiOpening } from "../../../production/opening/ai-opening-proposal";
import { proposeAiGeneralGathering } from "../../../economy/gathering/ai-general-gathering-proposal";
import { aiDeadline } from "../../../../contracts/ai-core-types";
import type { AiBrainState } from "../../../../contracts/state/ai-state-contracts";
import { createAiProfileConfig } from "../../../../profiles/ai-profile-defaults";
import { AI_TRANSPORT_BOARDING_TIMEOUT_TICKS, AiTransportManager, createAiTransportPlan } from "../ai-transport-manager";
import {
  actor,
  built,
  catalog,
  fromNodeId,
  observation,
  route,
  routeRequest,
  toNodeId
} from "../../../../testing/fixtures/transport/ai-transport-manager-test-fixture";

describe("AiTransportManager CommonBoat lifecycle", () => {
  it("reserves, gathers, boards, travels, unloads, regroups and releases mission ownership", () => {
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    let state = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "balanced"
    });
    const plan = createAiTransportPlan({
      planId: "transport:island-1",
      routeRequest,
      route,
      tick: 20,
      missionKind: "island_establishment",
      estimatedTravelTicks: 40,
      passengers: [
        { actorId: "worker-1", role: "builder", indispensable: true, handoff: "economy" },
        { actorId: "guard-1", role: "protection", indispensable: true, handoff: "squad" }
      ]
    });
    state = { ...state, transport: [plan] };
    const manager = new AiTransportManager(() => catalog);
    const boat = {
      ...actor("boat-1", ObjectNames.CommonBoat, built.waterNodeByTileKey.get("1,0")!, 1),
      capabilities: [
        {
          id: "boat",
          family: "transport",
          level: 1,
          domains: ["water" as const],
          targetDomains: [],
          capacity: { status: "known" as const, value: 4, observedTick: 20 }
        }
      ],
      containerState: {
        status: "known" as const,
        value: { capacity: 4, passengerIds: [], pendingPassengerIds: [], mobileDomains: ["water" as const] },
        observedTick: 20
      }
    };
    const atPickup = [
      actor("worker-1", ObjectNames.TivaraWorker, fromNodeId, 0),
      actor("guard-1", ObjectNames.TivaraMacemanMale, fromNodeId, 0),
      boat
    ];

    for (const tick of [20, 21, 22, 23]) {
      const result = manager.propose(observation(atPickup, tick), state);
      state = { ...state, transport: result.statePatch!.transport! };
    }
    expect(state.transport[0]?.phase).toBe("boarding");
    expect(manager.propose(observation(atPickup, 24), state).intents).toContainEqual(
      expect.objectContaining({ kind: "board", transportId: "boat-1" })
    );

    // Sample the original boarding deadline without advancing or replacing its episode.
    const boardingDeadline = state.transport[0]?.lifecycle?.phaseDeadline.dueTick;
    if (boardingDeadline === undefined) throw new Error("boarding_deadline_missing");
    expect(boardingDeadline).toBe(23 + AI_TRANSPORT_BOARDING_TIMEOUT_TICKS);
    const beforeDeadline = manager.propose(observation(atPickup, boardingDeadline - 1), state);
    expect(beforeDeadline.statePatch?.transport?.[0]?.phase).toBe("boarding");
    const atDeadline = manager.propose(observation(atPickup, boardingDeadline), state);
    expect(atDeadline.statePatch?.transport?.[0]).toEqual(expect.objectContaining({ phase: "reserving" }));
    expect(atDeadline.statePatch?.transport?.[0]?.lifecycle).toEqual(
      expect.objectContaining({ recoveryAttempt: 1, assignedTransportIds: [], seatAssignments: [] })
    );

    const reducedCapacity = atPickup.map((entry) => entry.actorId === "boat-1" ? {
      ...boat,
      containerState: { ...boat.containerState, value: { ...boat.containerState.value, capacity: 1 } }
    } : entry);
    const capacityLoss = manager.propose(observation(reducedCapacity, 24), state);
    expect(capacityLoss.statePatch?.transport?.[0]).toMatchObject({
      phase: "recovering", lifecycle: { terminalReason: "carrier_capacity_or_ownership_changed" }
    });
    expect(capacityLoss.intents).toHaveLength(0);

    const loaded = atPickup.map((entry) =>
      entry.actorId === "boat-1"
        ? {
            ...entry,
            containerState: {
              status: "known" as const,
              value: {
                capacity: 4,
                passengerIds: ["guard-1", "worker-1"],
                pendingPassengerIds: [],
                mobileDomains: ["water" as const]
              },
              observedTick: 25
            }
          }
        : { ...entry, containedInActorId: "boat-1" }
    );
    let result = manager.propose(observation(loaded, 25), state);
    state = { ...state, transport: result.statePatch!.transport! };
    expect(state.transport[0]?.phase).toBe("transit");

    const landed = loaded.map((entry) => ({
      ...entry,
      logicalPosition: { status: "known" as const, value: { x: 3, y: 0, z: 0 }, observedTick: 26 }
    }));
    for (const tick of [26, 27]) {
      result = manager.propose(observation(landed, tick), state);
      state = { ...state, transport: result.statePatch!.transport! };
    }
    expect(state.transport[0]?.phase).toBe("unloading");
    expect(manager.propose(observation(landed, 28), state).intents).toContainEqual(
      expect.objectContaining({ kind: "unload", transportId: "boat-1" })
    );
    const lease = (id: string): AiBrainState["reservations"][number] => ({
      claimId: `claim:transport:${id}`, ownerPlanId: "plan:transport:island-1", subjectKey: `actor:${id}`,
      state: { kind: "provisional", expiresAt: aiDeadline(200) }, prerequisites: [], createdTick: 20
    });
    const reservations: AiBrainState["reservations"] = [
      lease("worker-1"), lease("guard-1"), lease("boat-1"),
      { ...lease("worker-1"), claimId: "claim:paid", state: { kind: "applied_spending", appliedTick: 20 } },
      { ...lease("boat-1"), claimId: "claim:pending", state: { kind: "dispatched", commandId: "command:pending" } },
      { ...lease("worker-1"), claimId: "claim:foreign", ownerPlanId: "plan:foreign" }
    ];
    expect([...aiTransportReleasedClaimIds({ ...state, reservations })]).toEqual([]);

    const unloaded = landed.map((entry) =>
      entry.actorId === "boat-1"
        ? {
            ...entry,
            containerState: {
              status: "known" as const,
              value: { capacity: 4, passengerIds: [], pendingPassengerIds: [], mobileDomains: ["water" as const] },
              observedTick: 29
            }
          }
        : {
            ...entry,
            containedInActorId: null,
            accessNodeId: { status: "known" as const, value: toNodeId, observedTick: 29 }
          }
    );
    for (const tick of [29, 30, 31]) {
      result = manager.propose(observation(unloaded, tick), state);
      state = { ...state, transport: result.statePatch!.transport! };
    }
    expect(state.transport[0]).toEqual(
      expect.objectContaining({ phase: "completed", passengerIds: [], transportIds: [], lifecycle: expect.objectContaining({
        assignedTransportIds: [], seatAssignments: [], assignedCapacity: 0
      }) })
    );
    expect([...aiTransportReleasedClaimIds({ ...state, reservations })].sort()).toEqual([
      "claim:transport:boat-1", "claim:transport:guard-1", "claim:transport:worker-1"
    ]);

    // A later economy decision can use the original landed passenger once the brain releases its lease.
    const landedWorker = unloaded.find((entry) => entry.actorId === "worker-1");
    if (!landedWorker) throw new Error("landed_worker_missing");
    const worker = { ...landedWorker, activeOrder: { status: "known" as const, value: null, observedTick: 32 } };
    const source = {
      ...actor("island-tree", ObjectNames.Tree1, toNodeId, 4), owner: null,
      relation: "neutral" as const, visibility: "visible" as const,
      resourceState: { status: "known" as const, observedTick: 32, value: {
        resourceType: ResourceType.Wood,
        available: { status: "known" as const, value: 100, observedTick: 32 },
        carried: { status: "unknown" as const, reason: "not_observed" as const },
        growthReadyTick: { status: "unknown" as const, reason: "not_supported" as const },
        serviceCapacity: { status: "known" as const, value: 1, observedTick: 32 }
      } }
    };
    const gatherCatalog = { ...catalog, entries: [...catalog.entries, {
      ...catalog.entries[0]!, capabilityId: "landed-worker", sourceObjectName: ObjectNames.TivaraWorker,
      movementDomains: ["ground" as const], cargoCapacity: null, gathers: [ResourceType.Wood]
    }] };
    const economyWorld = observation([worker, source], 32);
    const onlyTransportLeases = reservations.filter((claim) => claim.claimId.startsWith("claim:transport:"));
    const beforeRelease = { ...state, reservations: onlyTransportLeases };
    const releasedIds = aiTransportReleasedClaimIds(beforeRelease);
    const afterRelease = { ...beforeRelease, reservations: onlyTransportLeases.filter((claim) => !releasedIds.has(claim.claimId)) };
    const gather = (candidate: AiBrainState) => {
      const opening = proposeAiOpening(economyWorld, candidate, gatherCatalog);
      return proposeAiGeneralGathering(economyWorld, candidate, gatherCatalog, [worker], [], opening.reservedActorIds, 0);
    };
    expect(gather(beforeRelease)).toBeNull();
    expect(gather(afterRelease)).toMatchObject({ kind: "assign_gatherers", actorIds: ["worker-1"], sourceActorId: "island-tree" });
    expect(gather({ ...afterRelease, reservations: [reservations.find((claim) => claim.claimId === "claim:foreign")!] })).toBeNull();

    const next = createAiTransportPlan({
      planId: "transport:next", routeRequest, route, tick: 32, missionKind: "army_transfer", estimatedTravelTicks: 40,
      passengers: [{ actorId: "guard-2", role: "combat", indispensable: true, handoff: "squad" }]
    });
    let nextState = { ...state, transport: [...state.transport, next] };
    const nextActors = [...unloaded, actor("guard-2", ObjectNames.TivaraMacemanMale, fromNodeId, 0)];
    for (const tick of [32, 33]) {
      const proposal = manager.propose(observation(nextActors, tick), nextState);
      nextState = { ...nextState, transport: proposal.statePatch!.transport! };
    }
    const nextPlan = nextState.transport.find((entry) => entry.planId === "transport:next");
    expect(nextPlan).toMatchObject({ phase: "gather", transportIds: ["boat-1"], lifecycle: {
      assignedTransportIds: ["boat-1"], seatAssignments: [{ transportId: "boat-1", passengerIds: ["guard-2"] }]
    } });
  });

  it("bounds a lost indispensable passenger instead of producing endless boats", () => {
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "balanced"
    });
    const plan = createAiTransportPlan({
      planId: "transport:loss",
      routeRequest,
      route,
      tick: 20,
      missionKind: "army_transfer",
      estimatedTravelTicks: 40,
      passengers: [{ actorId: "worker-dead", role: "combat", indispensable: true, handoff: "squad" }]
    });
    const manager = new AiTransportManager(() => catalog);
    const result = manager.propose(observation([], 21), {
      ...initial,
      transport: [{ ...plan, phase: "reserving", lifecycle: { ...plan.lifecycle!, recoveryAttempt: 3 } }]
    });
    expect(result.statePatch?.transport?.[0]).toEqual(expect.objectContaining({ phase: "cancelled" }));
    expect(result.intents).toHaveLength(0);
  });

  it("cancels a second plan that tries to own the same passenger and destination", () => {
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "balanced"
    });
    const passengers = [
      { actorId: "worker-1", role: "combat" as const, indispensable: true, handoff: "squad" as const }
    ];
    const first = createAiTransportPlan({
      planId: "transport:a",
      routeRequest,
      route,
      tick: 20,
      missionKind: "army_transfer",
      estimatedTravelTicks: 40,
      passengers
    });
    const second = createAiTransportPlan({
      planId: "transport:b",
      routeRequest,
      route,
      tick: 20,
      missionKind: "army_transfer",
      estimatedTravelTicks: 40,
      passengers
    });
    const result = new AiTransportManager(() => catalog).propose(
      observation([actor("worker-1", ObjectNames.TivaraWorker, fromNodeId, 0)], 20),
      { ...initial, transport: [second, first] }
    );
    expect(result.statePatch?.transport?.map((entry) => [entry.planId, entry.phase])).toEqual([
      ["transport:a", "reserving"],
      ["transport:b", "cancelled"]
    ]);
  });
});

describe("AiTransportManager CommonBoat recovery and handoff", () => {
  it("revalidates an unsafe landing and enters bounded recovery without unloading", () => {
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "balanced"
    });
    const source = createAiTransportPlan({
      planId: "transport:unsafe",
      routeRequest,
      route,
      tick: 20,
      missionKind: "army_transfer",
      estimatedTravelTicks: 40,
      passengers: [{ actorId: "guard-1", role: "combat", indispensable: true, handoff: "squad" }]
    });
    const transportPlan = {
      ...source,
      phase: "landing" as const,
      transportIds: ["boat-1"],
      lifecycle: {
        ...source.lifecycle!,
        assignedTransportIds: ["boat-1"],
        seatAssignments: [{ transportId: "boat-1", passengerIds: ["guard-1"] }],
        assignedCapacity: 1,
        pickupTransferId: route.pickupCandidates[0]!.transferId,
        landingTransferId: route.landingCandidates[0]!.transferId
      }
    };
    const enemies = Array.from({ length: 6 }, (_, index) => ({
      ...actor(`enemy-${index}`, ObjectNames.TivaraMacemanMale, toNodeId, 2),
      relation: "enemy" as const,
      owner: 2,
      visibility: "visible" as const
    }));
    const result = new AiTransportManager(() => catalog).propose(
      observation(
        [
          actor("guard-1", ObjectNames.TivaraMacemanMale, fromNodeId, 1),
          {
            ...actor("boat-1", ObjectNames.CommonBoat, built.waterNodeByTileKey.get("1,0")!, 1),
            containerState: {
              status: "known" as const,
              value: {
                capacity: 4,
                passengerIds: ["guard-1"],
                pendingPassengerIds: [],
                mobileDomains: ["water" as const]
              },
              observedTick: 20
            }
          },
          ...enemies
        ],
        21
      ),
      { ...initial, transport: [transportPlan] }
    );
    expect(result.statePatch?.transport?.[0]).toEqual(expect.objectContaining({ phase: "recovering" }));
    expect(result.intents).toHaveLength(0);
  });

  it("hands off surviving cargo already ashore after its transport is lost", () => {
    const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
    const initial = createAiBrainState({
      playerNumber: 1,
      faction: FactionType.Tivara,
      profile,
      tick: 0,
      archetypeId: "balanced"
    });
    const source = createAiTransportPlan({
      planId: "transport:survivor",
      routeRequest,
      route,
      tick: 20,
      missionKind: "army_transfer",
      estimatedTravelTicks: 40,
      passengers: [{ actorId: "guard-1", role: "combat", indispensable: true, handoff: "squad" }]
    });
    const plan = {
      ...source,
      phase: "transit" as const,
      transportIds: ["lost-boat"],
      lifecycle: {
        ...source.lifecycle!,
        assignedTransportIds: ["lost-boat"],
        seatAssignments: [{ transportId: "lost-boat", passengerIds: ["guard-1"] }],
        assignedCapacity: 1
      }
    };
    const survivor = {
      ...actor("guard-1", ObjectNames.TivaraMacemanMale, toNodeId, 4),
      containedInActorId: null
    };
    const manager = new AiTransportManager(() => catalog);
    let result = manager.propose(observation([survivor], 21), { ...initial, transport: [plan] });
    expect(result.statePatch?.transport?.[0]?.phase).toBe("handoff");
    result = manager.propose(observation([survivor], 22), { ...initial, transport: result.statePatch!.transport! });
    expect(result.statePatch?.transport?.[0]).toEqual(
      expect.objectContaining({ phase: "completed", passengerIds: [], transportIds: [] })
    );
  });
});
