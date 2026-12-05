import type { NativeScenarioWorld } from "../../contracts/scenarios/native-scenario-world.ts";
import { actor } from "./native-world-geometry.ts";

/** Unregistered candidate; the inherited fighter location and every resulting footprint remain to be audited. */
export const H01_OBSTRUCTION_CANDIDATE_MAP = "AI Focused Economy (test only)";

export function nativeH01ObstructionCandidateWorld(openDeadlineTick: number): NativeScenarioWorld {
  if (!Number.isSafeInteger(openDeadlineTick) || openDeadlineTick <= 0)
    throw new Error("h01_candidate_requires_derived_open_deadline");
  const terrainPatches: NativeScenarioWorld["terrainPatches"] = [];
  // The starting fighter is estimated near (7,8), from the map's native spawn and actor widths.
  for (let x = 5; x <= 9; x++) for (let y = 6; y <= 10; y++) {
    if ((x === 5 || x === 9 || y === 6 || y === 10) && !(x === 9 && y === 8))
      terrainPatches.push({ x, y, terrain: "grass", blocked: true });
  }
  return {
    fixtureId: "h-01-tivara-obstruction-candidate",
    requireFactionRoster: true,
    actors: [actor("recovery-door", "Wall", 2, 9, 8), actor("mission-target", "WorkMill", 1, 12, 8)],
    existingActorBindings: [
      { fixtureActorId: "original-home", actorName: "Sandhold", owner: 2 },
      { fixtureActorId: "army-0", actorName: "TivaraMacemanMale", owner: 2 },
      { fixtureActorId: "enemy-home", actorName: "FrostForge", owner: 1 },
      { fixtureActorId: "enemy-fighter", actorName: "SkaduweeMagicianFemale", owner: 1 }
    ],
    resourceGrants: [],
    resourceStarts: [{ playerNumber: 2, amounts: { food: 0, wood: 0, stone: 0, minerals: 0 } }],
    controls: [],
    events: [{ id: "loss-recovery-door", tick: openDeadlineTick, kind: "destroy_owned_actor", owner: 2,
      objectName: "Wall", fixtureActorId: "recovery-door",
      recoveryTrigger: { actorFixtureActorId: "army-0", targetFixtureActorId: "mission-target" } }],
    initialOrders: [],
    protectedRoutes: [],
    terrainPatches,
    terrainPreserveFootprints: true
  };
}
