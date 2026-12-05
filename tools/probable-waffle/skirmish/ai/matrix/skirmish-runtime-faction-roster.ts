import type { NativeScenarioWorld } from "../contracts/scenarios/native-scenario-world.ts";

/**
 * Authoritative faction actor rosters matching TechTreeBuilder graph reachability from Sandhold (Tivara)
 * and FrostForge (Skaduwee). Legacy shared "Granary" is intentionally excluded from both rosters.
 */
const sharedLegalActors = [
  "WorkMill",
  "MiningCamp",
  "Field",
  "WatchTower",
  "Wall",
  "Stairs",
  "ForestWendigo",
  "CommonBoat",
  "VikingBoat",
  "Catapult",
  "Ballista",
  "Cannon"
] as const;

export const FACTION_ACTOR_ROSTERS: Readonly<Record<"Tivara" | "Skaduwee", ReadonlySet<string>>> = {
  Tivara: new Set([
    ...sharedLegalActors,
    "Sandhold",
    "Olival",
    "AnkGuard",
    "Temple",
    "TivaraDock",
    "TivaraSiegeWorkshop",
    "TivaraGranary",
    "TivaraWorker",
    "TivaraWorkerMale",
    "TivaraWorkerFemale",
    "TivaraSlingshotFemale",
    "TivaraMacemanMale",
    "TivaraAlchemist",
    "Corpy",
    "Medusa"
  ]),
  Skaduwee: new Set([
    ...sharedLegalActors,
    "FrostForge",
    "InfantryInn",
    "Owlery",
    "Emberstone",
    "SkaduweeDock",
    "SkaduweeSiegeWorkshop",
    "SkaduweeGranary",
    "SkaduweeWorker",
    "SkaduweeWorkerMale",
    "SkaduweeWorkerFemale",
    "SkaduweeMagicianFemale",
    "SkaduweeRangedFemale",
    "SkaduweeWarriorMale",
    "SkaduweeOwl",
    "Banshee"
  ])
};

export function isActorLegalForFaction(actorName: string, faction: "Tivara" | "Skaduwee"): boolean {
  return FACTION_ACTOR_ROSTERS[faction].has(actorName);
}

/** Validate owned preset actors, queues, construction orders, and events against faction rosters before Playwright launches. */
export function validatePresetFactionLegality(
  world: NativeScenarioWorld,
  scenarioId: string,
  variantId: string,
  ownerFactions: ReadonlyMap<number, "Tivara" | "Skaduwee">
): void {
  const check = (actorName: string, owner: number | null | undefined, identity: string) => {
    if (owner === null || owner === undefined) return;
    const faction = ownerFactions.get(owner);
    if (!faction) return;
    if (!isActorLegalForFaction(actorName, faction)) {
      throw new Error(`prelaunch_illegal_faction_actor:${scenarioId}:${variantId}:${identity}:${actorName}:${faction}`);
    }
  };

  for (const actor of world.actors ?? []) {
    check(actor.actorName, actor.owner, actor.fixtureActorId);
  }
  for (const binding of world.existingActorBindings ?? []) {
    check(binding.actorName, binding.owner, binding.fixtureActorId);
  }
  for (const order of world.constructionOrders ?? []) {
    const builder = (world.actors ?? []).find((actor) => actor.fixtureActorId === order.builderFixtureActorIds[0]);
    check(order.actorName, builder?.owner, order.fixtureActorId);
  }
  for (const queue of world.queues ?? []) {
    const producer = [...(world.actors ?? []), ...(world.existingActorBindings ?? [])].find(
      (actor) => actor.fixtureActorId === queue.producerFixtureActorId
    );
    check(queue.actorName, producer?.owner, queue.producerFixtureActorId);
  }
  for (const event of world.events ?? []) {
    check(event.objectName, event.owner, event.id);
  }
}
