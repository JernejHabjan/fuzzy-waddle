import { combatActor, fixtureState, manager, observation, squad } from "../../../../testing/fixtures/tactics/ai-tactics-test-fixtures";
import { selectAiReinforcementFront } from "../ai-tactics-reinforcement-allocation";
import { estimateAiEngagement } from "../../combat/ai-tactics-combat";

/** Synthetic decision controls: no native path, order application or combat result is implied. */
function fixture(equal = false) {
  const important = combatActor("important", "enemy", 0, "ground", 1000, { capabilityFamilies: ["produce"] });
  const minor = combatActor("minor", "enemy", 0, "ground", 1000,
    { capabilityFamilies: [equal ? "produce" : "gather"] });
  const originalA = combatActor("original-a", "self", 0);
  const originalB = combatActor("original-b", "self", 0);
  const arrivals = Array.from({ length: 6 }, (_, index) => combatActor(`arrival-${index}`, "self", 0));
  const squads = [
    { ...squad("squad:a", "attack", [originalA.actorId]), objectiveId: important.actorId, actorIds: [originalA.actorId] },
    { ...squad("squad:b", "attack", [originalB.actorId]), objectiveId: minor.actorId, actorIds: [originalB.actorId] }
  ];
  const actors = [originalA, originalB, ...arrivals, important, minor];
  return { important, minor, arrivals, squads, world: observation(actors), actorById: new Map(actors.map((actor) => [actor.actorId, actor])) };
}

it("STRAT-13 distinguishes unequal observed front risks for the same friendly force", () => {
  const defender = combatActor("defender", "self", 0, "ground", 1000, { damage: 10 });
  const light = combatActor("threat", "enemy", 3, "ground", 1000, { damage: 2 });
  const severe = combatActor("threat", "enemy", 3, "ground", 1000, { damage: 30 });
  const lightEstimate = estimateAiEngagement([defender], [light], 64);
  const severeEstimate = estimateAiEngagement([defender], [severe], 64);
  expect(lightEstimate.confidencePermille).toBe(1000);
  expect(severeEstimate.predictedFriendlyLossPermille).toBeGreaterThan(lightEstimate.predictedFriendlyLossPermille);
});

it("FIGHT-03 allocates by observed target value while retaining both original fronts", () => {
  const f = fixture();
  // At equal position with no recorded route, existing scoring gives 280 to production and 180 to gathering.
  for (const actor of f.arrivals) {
    const id = selectAiReinforcementFront(actor, f.squads, f.world, f.actorById);
    const target = f.squads.find((entry) => entry.squadId === id);
    if (!target) throw new Error("reinforcement_front_missing");
    target.actorIds.push(actor.actorId);
  }
  expect(f.squads.map((entry) => entry.actorIds.length)).toEqual([5, 3]);
  expect(f.squads[0]?.actorIds).toContain("original-a");
  expect(f.squads[1]?.actorIds).toContain("original-b");
  expect(new Set(f.squads.flatMap((entry) => entry.actorIds)).size).toBe(8);
});

it("FIGHT-03 splits equal fronts deterministically despite input order", () => {
  const f = fixture(true);
  for (const actor of f.arrivals) {
    const id = selectAiReinforcementFront(actor, [...f.squads].reverse(), f.world, f.actorById);
    const target = f.squads.find((entry) => entry.squadId === id);
    if (!target) throw new Error("reinforcement_front_missing");
    target.actorIds.push(actor.actorId);
  }
  expect(f.squads.map((entry) => entry.actorIds.length)).toEqual([4, 4]);
  expect(f.squads[0]?.actorIds[1]).toBe("arrival-0");
});

it("FIGHT-03 excludes a blocked distant front and keeps the single-front fallback", () => {
  const f = fixture();
  const actor = { ...f.arrivals[0]!, accessNodeId: { status: "known" as const, value: "access:home" as const, observedTick: 100 } };
  const blocked = { ...f.important, logicalPosition: { status: "known" as const, value: { x: 20, y: 0, z: 0 }, observedTick: 100 },
    accessNodeId: { status: "known" as const, value: "access:blocked" as const, observedTick: 100 } };
  const world = { ...f.world, accessProducts: [{ queryId: "route:blocked", revision: 1, status: "blocked" as const,
    fromNodeId: "access:home" as const, toNodeId: "access:blocked" as const, domains: ["ground" as const], updatedTick: 100 }] };
  const byId = new Map(f.actorById).set(blocked.actorId, blocked);
  expect(selectAiReinforcementFront(actor, f.squads, world, byId)).toBe("squad:b");
  expect(selectAiReinforcementFront(actor, [f.squads[0]!], world, byId)).toBeUndefined();
});

it("FIGHT-03 leaves a reinforcement unassigned when neither visible front can be reached", () => {
  const f = fixture();
  const actor = { ...f.arrivals[0]!, accessNodeId: { status: "known" as const, value: "access:home" as const, observedTick: 100 } };
  const distant = [f.important, f.minor].map((target, index) => ({ ...target,
    logicalPosition: { status: "known" as const, value: { x: 20, y: index, z: 0 }, observedTick: 100 },
    accessNodeId: { status: "known" as const, value: `access:blocked-${index}` as `access:${string}`, observedTick: 100 }
  }));
  const world = { ...f.world, accessProducts: distant.map((target, index) => ({ queryId: `route:blocked-${index}`,
    revision: 1, status: "blocked" as const, fromNodeId: "access:home" as const, toNodeId: target.accessNodeId.value,
    domains: ["ground" as const], updatedTick: 100 })) };
  const byId = new Map(f.actorById);
  distant.forEach((target) => byId.set(target.actorId, target));
  expect(selectAiReinforcementFront(actor, f.squads, world, byId)).toBeNull();
});

it("FIGHT-03 carries the allocated original actors into separate tactical squads", () => {
  const f = fixture();
  const proposal = manager.propose(f.world, fixtureState(f.squads));
  const first = proposal.statePatch?.squadUpdates?.find((entry) => entry.squadId === "squad:a");
  const second = proposal.statePatch?.squadUpdates?.find((entry) => entry.squadId === "squad:b");
  expect(first?.actorIds).toHaveLength(5);
  expect(second?.actorIds).toHaveLength(3);
  expect(new Set([...(first?.actorIds ?? []), ...(second?.actorIds ?? [])]).size).toBe(8);
});
