import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

type Actor = Phaser.GameObjects.GameObject;

export const ActorLogicalPositionChangedEvent = "actor-logical-position-changed";

/** Coarse buckets over authoritative center tiles, updated lazily for actors that moved or changed footprint. */
export class ActorSpatialIndex {
  private static readonly bucketSize = 8;
  private readonly order = new Map<Actor, number>();
  private readonly dirty = new Set<Actor>();
  private readonly bucketByActor = new Map<Actor, string>();
  private readonly buckets = new Map<string, Set<Actor>>();
  private readonly unpositioned = new Set<Actor>();
  private nextOrder = 0;

  register(actor: Actor): void {
    this.order.set(actor, this.nextOrder++);
    this.dirty.add(actor);
  }

  unregister(actor: Actor): void {
    this.dirty.delete(actor);
    this.order.delete(actor);
    this.removePosition(actor);
  }

  invalidate(actor: Actor): void {
    if (this.order.has(actor)) this.dirty.add(actor);
  }

  nearby(center: Vector2Simple, radius: number, readTile: (actor: Actor) => Vector2Simple | null | undefined): Actor[] {
    for (const actor of this.dirty) this.updatePosition(actor, readTile(actor));
    this.dirty.clear();

    const size = ActorSpatialIndex.bucketSize;
    const actors = [...this.unpositioned];
    for (let y = Math.floor((center.y - radius) / size); y <= Math.floor((center.y + radius) / size); y++) {
      for (let x = Math.floor((center.x - radius) / size); x <= Math.floor((center.x + radius) / size); x++) {
        const bucket = this.buckets.get(`${x},${y}`);
        if (bucket) actors.push(...bucket);
      }
    }
    // Preserve registration order for consumers that observe candidate order.
    return actors.sort((left, right) => (this.order.get(left) ?? 0) - (this.order.get(right) ?? 0));
  }

  clear(): void {
    this.order.clear();
    this.dirty.clear();
    this.bucketByActor.clear();
    this.buckets.clear();
    this.unpositioned.clear();
  }

  private updatePosition(actor: Actor, tile: Vector2Simple | null | undefined): void {
    // Null means the caller excluded the actor. Undefined is an eligible actor with no resolved tile.
    if (tile === null) {
      this.removePosition(actor);
      return;
    }
    const size = ActorSpatialIndex.bucketSize;
    const key = tile && `${Math.floor(tile.x / size)},${Math.floor(tile.y / size)}`;
    if (key !== undefined && key === this.bucketByActor.get(actor)) return;
    this.removePosition(actor);
    if (key === undefined) {
      this.unpositioned.add(actor);
      return;
    }
    this.bucketByActor.set(actor, key);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = new Set();
      this.buckets.set(key, bucket);
    }
    bucket.add(actor);
  }

  private removePosition(actor: Actor): void {
    this.unpositioned.delete(actor);
    const key = this.bucketByActor.get(actor);
    if (key === undefined) return;
    this.bucketByActor.delete(actor);
    const bucket = this.buckets.get(key);
    bucket?.delete(actor);
    if (bucket?.size === 0) this.buckets.delete(key);
  }
}
