import { firstLaneContact, nearestOnSegment } from "./market-combat-geometry";
import type { MarketAttackArea, MarketBarrel, MarketBay, MarketEnemy } from "./market-combat-types";

/** Cap an attack at its first eligible prop so a charge cannot hit through its stopping point. */
export function interceptMarketAttack(
  enemy: MarketEnemy,
  attack: { area: MarketAttackArea; travel?: Extract<MarketAttackArea, { shape: "lane" }> },
  bays: readonly MarketBay[],
  barrels: readonly MarketBarrel[]
): { area: MarketAttackArea; bay?: MarketBay; barrel?: MarketBarrel } {
  const { travel } = attack;
  if (!travel) return { area: attack.area };
  const bay =
    enemy.kind === "bram"
      ? firstLaneContact(
          bays.filter((bay) => !bay.lit),
          travel
        )
      : undefined;
  const barrel =
    enemy.kind === "till"
      ? firstLaneContact(
          barrels.filter((barrel) => !barrel.broken),
          travel
        )
      : undefined;
  const stop = bay ?? barrel;
  if (!stop) return { area: attack.area };
  const endpoint = nearestOnSegment(stop, travel.from, travel.to);
  enemy.x = endpoint.x;
  enemy.y = endpoint.y;
  return { area: { ...travel, to: endpoint }, bay, barrel };
}
