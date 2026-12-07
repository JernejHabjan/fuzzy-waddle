import type { nativeScenarioContext } from "../contracts/skirmish-ai-native-scenario-context";
import { nativeAppliedWeaponHits } from "../combat/effects/skirmish-ai-native-combat-effects";

/** A legal applied hit must start and land at the arrived original defender's elevated post. */
export function nativeWallElevatedImpact(context: ReturnType<typeof nativeScenarioContext>): boolean {
  const ranged = context.roles["ranged-probe"], target = context.roles["contact-group"];
  if (!ranged || !target) return false;
  const postAt = (tick: number) => context.capture?.frontiers?.intervals.flatMap((interval) => {
    if (tick < interval.closedFromTick || tick > interval.closedThroughTick) return [];
    return interval.actors.filter(({ identity, position, tile }) =>
      identity.actorId === ranged && identity.active && identity.alive && identity.indexed && identity.finished &&
      !!position && position.z >= 64 && !!tile
    ).map(({ tile }) => tile!);
  }) ?? [];
  return nativeAppliedWeaponHits(context, target, 0, (tick, sequence, hit) => {
    if (hit.damage.initiator?.actorId !== ranged) return false;
    const positions = postAt(tick), atHit = postAt(hit.tick);
    return positions.some((post) => atHit.some((tile) => tile.x === post.x && tile.y === post.y) &&
      context.arrived(ranged).some((movement) => movement.observations.some((entry) =>
        entry.spatial.phase === "arrived" && entry.sequence < sequence && entry.tick <= tick &&
        entry.spatial.actualTile?.x === post.x && entry.spatial.actualTile?.y === post.y
      ))
    );
  }).length > 0;
}
