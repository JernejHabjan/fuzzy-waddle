import type { NativeScenarioWorld } from "../../contracts/scenarios/native-scenario-world.ts";
import { actor } from "./native-world-geometry.ts";

/**
 * Unregistered 24x24 authoring candidate. The attack and its applied receipt are native AI work;
 * the pinned loss occurs only afterwards. The caller must supply a separately derived loss bound.
 * Inherited spawns remain bound for the later setup audit; target footprints and AI selection are unproved.
 */
export const H05_TARGET_LOSS_CANDIDATE_MAP = "AI Focused Economy (test only)";

export function nativeH05TargetLossCandidateWorld(lossDeadlineTick: number): NativeScenarioWorld {
  if (!Number.isSafeInteger(lossDeadlineTick) || lossDeadlineTick <= 0)
    throw new Error("h05_candidate_requires_derived_loss_deadline");
  return {
    fixtureId: "h-05-tivara-target-loss-candidate",
    requireFactionRoster: true,
    actors: [
      actor("authority-target", "WorkMill", 1, 10, 7),
      actor("release-alternative", "WorkMill", 1, 13, 12)
    ],
    existingActorBindings: [
      { fixtureActorId: "original-home", actorName: "Sandhold", owner: 2 },
      { fixtureActorId: "original-fighter", actorName: "TivaraMacemanMale", owner: 2 },
      { fixtureActorId: "enemy-home", actorName: "FrostForge", owner: 1 },
      { fixtureActorId: "enemy-fighter", actorName: "SkaduweeMagicianFemale", owner: 1 }
    ],
    resourceGrants: [],
    resourceStarts: [{ playerNumber: 2, amounts: { food: 0, wood: 0, stone: 0, minerals: 0 } }],
    controls: [],
    events: [{ id: "loss-optional-purpose", tick: lossDeadlineTick, kind: "destroy_owned_actor", owner: 1,
      objectName: "WorkMill", fixtureActorId: "authority-target",
      attackTrigger: { attackerFixtureActorId: "original-fighter" } }],
    initialOrders: [],
    protectedRoutes: [],
    terrainPatches: []
  };
}
