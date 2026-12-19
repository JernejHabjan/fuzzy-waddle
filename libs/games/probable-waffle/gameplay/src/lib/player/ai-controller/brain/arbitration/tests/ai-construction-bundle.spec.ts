import { FactionType, ObjectNames, ProbableWaffleAiDifficulty, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { AiIntent } from "../../../contracts/commands/ai-intent";
import { createAiProfileConfig } from "../../../profiles/ai-profile-defaults";
import { createAiBrainState } from "../../state/create-ai-brain-state";
import { createAiTestObservation, createAiTestOwnedActor } from "../../../testing/fixtures/coordination/ai-test-fixtures";
import { arbitrateAiIntents } from "../ai-intent-arbiter";

/** Use real construct intents at the arbitration boundary; these prices do not stand in for native payment. */
it("H-12 admits complete construction bundles independent of proposal order and without partial holds", () => {
  const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
  const state = createAiBrainState({ playerNumber: 1, faction: FactionType.Tivara, profile, tick: 0, archetypeId: "balanced" });
  const producer: AiIntent = {
    kind: "construct", intentId: "intent:producer", effectId: "effect:producer", planId: "plan:producer",
    demandId: null, lane: "essential_economy", proposedTick: 20, urgencyClass: 1, utility: 900,
    preconditions: [{ kind: "actor_exists", actorId: "worker-1" }], reasonCode: "test:producer",
    builderIds: ["worker-1"], objectName: ObjectNames.AnkGuard, logicalPosition: { x: 4, y: 4, z: 0 }, siteKey: "producer",
    claims: [
      { kind: "actor", claimId: "claim:producer:actor", actorId: "worker-1" },
      { kind: "resource", claimId: "claim:producer:wood", resourceType: ResourceType.Wood, amount: 200 },
      { kind: "resource", claimId: "claim:producer:stone", resourceType: ResourceType.Stone, amount: 50 }
    ]
  };
  const field: AiIntent = {
    kind: "construct", intentId: "intent:field", effectId: "effect:field", planId: "plan:field",
    demandId: null, lane: "essential_economy", proposedTick: 20, urgencyClass: 1, utility: 800,
    preconditions: [{ kind: "actor_exists", actorId: "worker-2" }], reasonCode: "test:field",
    builderIds: ["worker-2"], objectName: ObjectNames.Field, logicalPosition: { x: 8, y: 8, z: 0 }, siteKey: "field",
    claims: [
      { kind: "actor", claimId: "claim:field:actor", actorId: "worker-2" },
      { kind: "resource", claimId: "claim:field:wood", resourceType: ResourceType.Wood, amount: 60 }
    ]
  };
  const third: AiIntent = {
    kind: "construct", intentId: "intent:third", effectId: "effect:third", planId: "plan:third",
    demandId: null, lane: "essential_economy", proposedTick: 20, urgencyClass: 1, utility: 700,
    preconditions: [{ kind: "actor_exists", actorId: "worker-3" }], reasonCode: "test:third",
    builderIds: ["worker-3"], objectName: ObjectNames.Olival, logicalPosition: { x: 10, y: 8, z: 0 }, siteKey: "third",
    claims: [
      { kind: "actor", claimId: "claim:third:actor", actorId: "worker-3" },
      { kind: "resource", claimId: "claim:third:wood", resourceType: ResourceType.Wood, amount: 100 }
    ]
  };
  const base = createAiTestObservation();
  const resource = base.resources[0];
  if (!resource) throw new Error("missing_test_resource");
  const decide = (wood: number, stone: number, intents: readonly AiIntent[]) => {
    const observation = {
      ...base,
      actors: [...base.actors, createAiTestOwnedActor("worker-2"), createAiTestOwnedActor("worker-3")],
      resources: [
        { ...resource, resourceType: ResourceType.Wood, stockpile: wood, reservedUnspent: 0, obligationsDue: 0 },
        { ...resource, resourceType: ResourceType.Stone, stockpile: stone, reservedUnspent: 0, obligationsDue: 0 }
      ]
    };
    return arbitrateAiIntents(observation, state, intents, [], profile, undefined);
  };
  for (const order of [[producer, field], [field, producer]]) {
    const scarce = decide(250, 50, order);
    expect(scarce.accepted.map((intent) => intent.intentId)).toEqual(["intent:producer"]);
    expect(scarce.decisions).toContainEqual(expect.objectContaining({
      intent: field, outcome: "rejected", reason: "resource_conflict", detail: ResourceType.Wood
    }));
    expect(decide(260, 50, order).accepted.map((intent) => intent.intentId)).toEqual(["intent:producer", "intent:field"]);
    const missingStone = decide(260, 49, [...order, third]);
    expect(missingStone.accepted.map((intent) => intent.intentId)).toEqual(["intent:field", "intent:third"]);
    expect(missingStone.decisions).toContainEqual(expect.objectContaining({
      intent: producer, outcome: "rejected", reason: "resource_conflict", detail: ResourceType.Stone
    }));
  }
});
