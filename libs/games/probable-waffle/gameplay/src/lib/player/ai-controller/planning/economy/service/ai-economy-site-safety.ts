import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import {
  getHighGroundRangeBonusForElevationDelta,
  TALL_HIGH_GROUND_BONUS_MULTIPLIER
} from "../../../../../entity/components/combat/high-ground-constants";
import type { AiObservation, AiObservedActor } from "../../../contracts/observation/ai-observation";
import { observedAiProducerThreats } from "../../construction/ai-producer-safety";

interface PreparedGroundThreat {
  readonly ox: number;
  readonly oy: number;
  readonly oz: number;
  readonly maxReach: number;
  readonly attacks: readonly {
    readonly minRange: number;
    readonly range: number;
    readonly highGroundRangeBonus?: number;
  }[];
}

interface EconomySiteSafety {
  readonly positionSafe: (position: Vector3Simple) => boolean;
  readonly actorSafe: (actor: AiObservedActor) => boolean;
}

const safetyByObservation = new WeakMap<AiObservation, EconomySiteSafety>();

/** Reuses current permitted weapon facts; includes adjacent worker contact cells, without inventing hidden threats. */
export function aiEconomySiteSafety(observation: AiObservation): EconomySiteSafety {
  const cached = safetyByObservation.get(observation);
  if (cached) return cached;

  const rawThreats = observedAiProducerThreats(observation);
  const preparedThreats: PreparedGroundThreat[] = [];
  for (const threat of rawThreats) {
    if (threat.logicalPosition.status !== "known" || threat.combatProfile?.status !== "known") continue;
    const groundAttacks = threat.combatProfile.value.attacks.filter(
      (attack) => attack.damage > 0 && attack.targetDomains.includes("ground")
    );
    if (groundAttacks.length === 0) continue;
    let maxReach = 0;
    for (const attack of groundAttacks) {
      const maxBonus = Math.max(0, attack.highGroundRangeBonus ?? 0) * TALL_HIGH_GROUND_BONUS_MULTIPLIER;
      const reach = attack.range + maxBonus + 1;
      if (reach > maxReach) maxReach = reach;
    }
    const origin = threat.logicalPosition.value;
    preparedThreats.push({
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      maxReach,
      attacks: groundAttacks
    });
  }

  const cache = new Map<string, boolean>();
  const positionSafe = (position: Vector3Simple): boolean => {
    if (preparedThreats.length === 0) return true;
    const key = `${position.x},${position.y},${position.z}`;
    const existing = cache.get(key);
    if (existing !== undefined) return existing;

    for (let t = 0; t < preparedThreats.length; t++) {
      const threat = preparedThreats[t]!;
      // Fast bounding-box reject before checking the 3x3 neighborhood.
      if (
        Math.abs(threat.ox - position.x) > threat.maxReach + 1 ||
        Math.abs(threat.oy - position.y) > threat.maxReach + 1
      ) {
        continue;
      }
      const elevationDelta = threat.oz - position.z;
      for (let dy = -1; dy <= 1; dy += 1) {
        const py = position.y + dy;
        const diffY = threat.oy - py;
        for (let dx = -1; dx <= 1; dx += 1) {
          const px = position.x + dx;
          const distance = Math.floor(Math.hypot(threat.ox - px, diffY));
          for (let a = 0; a < threat.attacks.length; a++) {
            const attack = threat.attacks[a]!;
            const bonus = getHighGroundRangeBonusForElevationDelta(elevationDelta, attack.highGroundRangeBonus);
            if (distance >= attack.minRange && distance <= attack.range + bonus) {
              cache.set(key, false);
              return false;
            }
          }
        }
      }
    }
    cache.set(key, true);
    return true;
  };

  const result: EconomySiteSafety = {
    positionSafe,
    actorSafe: (actor: AiObservedActor): boolean =>
      actor.logicalPosition.status !== "known" || positionSafe(actor.logicalPosition.value)
  };
  safetyByObservation.set(observation, result);
  return result;
}
