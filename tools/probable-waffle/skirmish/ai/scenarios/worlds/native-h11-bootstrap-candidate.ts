import type { NativeScenarioWorld } from "../../contracts/scenarios/native-scenario-world.ts";
import { actor } from "./native-world-geometry.ts";

/**
 * Deferred authoring candidate on the 24x24 focused map. This is deliberately not
 * registered as a runnable variant: footprint legality, action deadlines and capture
 * bounds still need independent derivation. No worker, work outcome or income is seeded.
 */
export const H11_BOOTSTRAP_CANDIDATE_MAP = "AI Focused Economy (test only)";

export function nativeH11BootstrapCandidateWorld(): NativeScenarioWorld {
  return {
    fixtureId: "h-11-tivara-bootstrap-candidate",
    requireFactionRoster: true,
    // The empty focused map supplies no resource actors; the starting tree is exhausted before tick zero.
    actors: [actor("exhausted-source", "Tree1", null, 10, 8)],
    // Ordinary faction starts still exist. Bind them explicitly so the later proof can audit their influence.
    existingActorBindings: [
      { fixtureActorId: "original-home", actorName: "Sandhold", owner: 2 },
      { fixtureActorId: "original-fighter", actorName: "TivaraMacemanMale", owner: 2 },
      { fixtureActorId: "enemy-home", actorName: "FrostForge", owner: 1 },
      { fixtureActorId: "enemy-fighter", actorName: "SkaduweeMagicianFemale", owner: 1 }
    ],
    resourceGrants: [],
    resourceStarts: [],
    controls: [],
    events: [],
    initialOrders: [],
    protectedRoutes: [],
    terrainPatches: [],
    sourceStocks: [{ fixtureActorId: "exhausted-source", amount: 0 }],
    // Existing setup independently prices and applies the complete definition-derived starting bank before AI work.
    recoveryStart: "bootstrap"
  };
}
