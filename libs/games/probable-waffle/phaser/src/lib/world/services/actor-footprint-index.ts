import type { GameObjects, Tilemaps } from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { getActorComponent } from "../../data/actor-component";
import { isGameObjectActiveInActiveScene } from "../../data/game-object-helper";
import { RepresentableComponent } from "../../entity/components/representable-component";
import { getCenterTileCoordUnderObject, getTileCoordsUnderObject } from "../../library/tile-under-object";
import { getPwActorDefinition } from "../../prefabs/definitions/actor-definitions";

/** Tile membership for live actors with definition-backed bounds and observable logical positions. */
export class ActorFootprintIndex {
  private readonly dirty = new Set<GameObjects.GameObject>();
  private readonly footprints = new Map<GameObjects.GameObject, readonly Vector2Simple[]>();
  private readonly cells = new Map<string, Set<GameObjects.GameObject>>();
  private readonly uncached = new Set<GameObjects.GameObject>();
  private readonly empty = new Set<GameObjects.GameObject>();

  invalidate(actor: GameObjects.GameObject): void {
    this.dirty.add(actor);
  }

  remove(actor: GameObjects.GameObject): void {
    this.dirty.delete(actor);
    this.uncached.delete(actor);
    this.removeFootprint(actor);
  }

  getFootprint(tilemap: Tilemaps.Tilemap, actor: GameObjects.GameObject): readonly Vector2Simple[] {
    if (this.dirty.has(actor)) this.refresh(tilemap, actor);
    // Raw Phaser transforms and inactive actors have no reliable bounds invalidation.
    const footprint = this.footprints.get(actor);
    return footprint && isGameObjectActiveInActiveScene(actor) ? footprint : getTileCoordsUnderObject(tilemap, actor);
  }

  getActiveActorsAtTiles(
    tilemap: Tilemaps.Tilemap,
    tiles: readonly Vector2Simple[],
    accepts: (actor: GameObjects.GameObject) => boolean,
    includeEmptyCenters = false
  ): Set<GameObjects.GameObject> {
    for (const actor of this.dirty) this.refresh(tilemap, actor);
    const result = new Set<GameObjects.GameObject>();
    for (const tile of tiles) {
      for (const actor of this.cells.get(this.key(tile)) ?? []) {
        if (!result.has(actor) && isGameObjectActiveInActiveScene(actor) && accepts(actor)) result.add(actor);
      }
    }
    for (const actor of this.uncached) {
      if (!isGameObjectActiveInActiveScene(actor) || !accepts(actor)) continue;
      const footprint = getTileCoordsUnderObject(tilemap, actor);
      if (footprint.some((cell) => tiles.some((tile) => tile.x === cell.x && tile.y === cell.y))) result.add(actor);
      if (includeEmptyCenters && !footprint.length) includeCenter(actor);
    }
    if (includeEmptyCenters) {
      for (const actor of this.empty) {
        if (isGameObjectActiveInActiveScene(actor) && accepts(actor)) includeCenter(actor);
      }
    }

    function includeCenter(actor: GameObjects.GameObject): void {
      const center = getCenterTileCoordUnderObject(tilemap, actor);
      if (center && tiles.some((tile) => tile.x === center.x && tile.y === center.y)) result.add(actor);
    }
    return result;
  }

  clear(): void {
    this.dirty.clear();
    this.footprints.clear();
    this.cells.clear();
    this.uncached.clear();
    this.empty.clear();
  }

  private refresh(tilemap: Tilemaps.Tilemap, actor: GameObjects.GameObject): void {
    // A lazily initialized RepresentableComponent can emit during the first footprint read.
    const cacheable =
      isGameObjectActiveInActiveScene(actor) &&
      getActorComponent(actor, RepresentableComponent) &&
      getPwActorDefinition(actor.name, null)?.components?.representable;
    if (cacheable) {
      const next = getTileCoordsUnderObject(tilemap, actor);
      this.uncached.delete(actor);
      const previous = this.footprints.get(actor);
      if (
        !previous ||
        previous.length !== next.length ||
        previous.some((tile, i) => {
          const other = next[i]!;
          return tile.x !== other.x || tile.y !== other.y;
        })
      ) {
        this.removeFootprint(actor);
        if (!next.length) this.empty.add(actor);
        for (const tile of next) {
          const key = this.key(tile);
          let actors = this.cells.get(key);
          if (!actors) this.cells.set(key, (actors = new Set()));
          actors.add(actor);
        }
        this.footprints.set(actor, next);
      }
    } else {
      this.removeFootprint(actor);
      this.uncached.add(actor);
    }
    this.dirty.delete(actor);
  }

  private removeFootprint(actor: GameObjects.GameObject): void {
    const footprint = this.footprints.get(actor);
    if (!footprint) return;
    this.footprints.delete(actor);
    this.empty.delete(actor);
    for (const tile of footprint) {
      const key = this.key(tile);
      const actors = this.cells.get(key);
      actors?.delete(actor);
      if (actors?.size === 0) this.cells.delete(key);
    }
  }

  private key(tile: Vector2Simple): string {
    return `${tile.x},${tile.y}`;
  }
}
