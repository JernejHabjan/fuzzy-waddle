import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";

/** Fail closed unless the ordinary local loss predicate began with exactly this core and its fatal hit is native. */
export function nativeLastBuildingFinish(
  context: ReturnType<typeof nativeScenarioContext>,
  core: string,
  winTick: number,
  hits: readonly Extract<AiRuntimeProductionFact, { kind: "native_damage" }>[]
): boolean {
  const opponent = context.opponent;
  const setup = opponent?.setup;
  const sequence = setup?.afterSequence;
  const lossCheck = setup?.lossCheck;
  if (
    !opponent || !setup || !lossCheck || sequence === undefined || !Number.isSafeInteger(sequence) || sequence < 0 ||
    lossCheck.playerNumber !== opponent.playerNumber || !lossCheck.allBuildingsMustBeEliminated
  )
    return false;
  const ownerSets = setup.lossBuildings?.filter((entry) => entry.playerNumber === opponent.playerNumber) ?? [];
  const owner = ownerSets[0];
  if (ownerSets.length !== 1 || !owner || owner.actorIds.length !== 1 || owner.actorIds[0] !== core) return false;
  const durability = setup.lossBuildingDurability?.filter((entry) => entry.actorId === core) ?? [];
  const initial = durability[0];
  if (durability.length !== 1 || !initial || !Number.isFinite(initial.maxHealth) || initial.maxHealth <= 0 ||
    initial.health !== Math.max(1, Math.floor(initial.maxHealth * 0.01)) || initial.armour !== 0) return false;
  const later = opponent.facts.filter((fact) => fact.sequence > sequence && fact.tick <= winTick);
  return hits.some((hit) => {
    const remaining = hit.damage.lossBuildingsAfter?.filter((entry) => entry.playerNumber === opponent.playerNumber) ?? [];
    return (
      hit.sequence > sequence && hit.tick <= winTick && hit.damage.target.actorId === core &&
      hit.damage.healthAfter === 0 &&
      remaining.length === 1 && remaining[0]?.actorIds.length === 0 &&
      later.some((fact) => fact.kind === "actor_unregistered" && fact.actorId === core && fact.actor?.alive === false &&
        fact.tick === hit.tick && fact.sequence < hit.sequence)
    );
  });
}
