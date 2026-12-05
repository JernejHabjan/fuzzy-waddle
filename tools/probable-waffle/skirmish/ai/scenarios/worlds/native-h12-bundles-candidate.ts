import type { NativeScenarioWorld } from "../../contracts/scenarios/native-scenario-world.ts";
import { actor, tile } from "./native-world-geometry.ts";

/** Deferred 24x24 candidate pair; only proposer enumeration and fixture ID differ. */
export const H12_BUNDLES_CANDIDATE_MAP = "AI Focused Economy (test only)";

export function nativeH12BundlesCandidateWorld(order: "forward" | "reverse", paidNeighborDeadlineTick: number): NativeScenarioWorld {
  if (!Number.isSafeInteger(paidNeighborDeadlineTick) || paidNeighborDeadlineTick <= 0)
    throw new Error("h12_candidate_requires_derived_paid_neighbor_deadline");
  return {
    fixtureId: `h-12-tivara-bundles-${order}-candidate`,
    requireFactionRoster: true,
    actors: [
      actor("free-builder", "TivaraWorkerMale", 2, 8, 10),
      actor("wood-worker", "TivaraWorkerMale", 2, 9, 8),
      actor("neighbor-builder", "TivaraWorkerMale", 2, 10, 12),
      actor("ready-granary", "TivaraGranary", 2, 8, 14),
      actor("wood-source", "Tree1", null, 10, 8)
    ],
    existingActorBindings: [
      { fixtureActorId: "original-home", actorName: "Sandhold", owner: 2 },
      { fixtureActorId: "original-fighter", actorName: "TivaraMacemanMale", owner: 2 },
      { fixtureActorId: "enemy-home", actorName: "FrostForge", owner: 1 },
      { fixtureActorId: "enemy-fighter", actorName: "SkaduweeMagicianFemale", owner: 1 }
    ],
    resourceGrants: [],
    // Field (60) + AnkGuard (200), short by one default three-wood cargo. The gate releases after the real neighbor charge.
    resourceStarts: [{ playerNumber: 2, amounts: { food: 0, wood: 257, stone: 50, minerals: 0 } }],
    controls: [],
    events: [],
    initialOrders: [],
    protectedRoutes: [],
    terrainPatches: [],
    constructionOrders: [{
      fixtureActorId: "paid-neighbor-site",
      actorName: "Olival",
      builderFixtureActorIds: ["neighbor-builder"],
      position: tile(12, 13)
    }],
    proposalOrder: order,
    stagedPaidNeighbor: { fixtureActorId: "paid-neighbor-site", deadlineTick: paidNeighborDeadlineTick }
  };
}
