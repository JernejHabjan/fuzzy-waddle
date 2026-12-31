import type Phaser from "phaser";
import type { PlayerNumber, Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../data/actor-component";
import { arePlayersAllied } from "../../data/player-relation";
import type { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { TrapComponent } from "../components/building/trap-component";
import { OwnerComponent } from "../components/owner-component";

/** Applies a scan to the armed traps in the area when the cast resolves. */
export function revealEnemyTraps(
  scene: Phaser.Scene,
  index: Pick<ActorIndexSystem, "getActiveActorsAtTiles">,
  casterPlayer: PlayerNumber,
  center: Vector2Simple,
  radius: number,
  durationMs: number
): void {
  // A diagonal pair of logical tile steps spans one isometric tile width.
  // This disk uses the same width and half-height ellipse as the targeting cursor.
  const extent = Math.floor(radius * Math.SQRT2);
  const radiusSquared = 2 * radius * radius;
  const tiles: Vector2Simple[] = [];
  for (let dy = -extent; dy <= extent; dy++) {
    for (let dx = -extent; dx <= extent; dx++) {
      if (dx * dx + dy * dy <= radiusSquared) tiles.push({ x: center.x + dx, y: center.y + dy });
    }
  }

  const traps = index.getActiveActorsAtTiles(tiles, (actor) => {
    if (!getActorComponent(actor, TrapComponent)?.isConcealedFromEnemies()) return false;
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
    return owner !== undefined && !arePlayersAllied(scene, casterPlayer, owner);
  });
  for (const actor of traps) {
    getActorComponent(actor, TrapComponent)?.revealForPlayer(casterPlayer, durationMs);
  }
}
