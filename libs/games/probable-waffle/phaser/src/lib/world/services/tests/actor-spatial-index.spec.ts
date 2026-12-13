import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { ActorSpatialIndex } from "../actor-spatial-index";

describe("ActorSpatialIndex", () => {
  it("refreshes moving and removed actors while retaining candidate order and unresolved positions", () => {
    type Actor = Phaser.GameObjects.GameObject;
    const crossing = {} as Actor;
    const nearby = {} as Actor;
    const unresolved = {} as Actor;
    const excluded = {} as Actor;
    const tiles = new Map<Actor, Vector2Simple | null>([
      [crossing, { x: 27, y: 1 }],
      [nearby, { x: 8, y: 1 }],
      [excluded, null]
    ]);
    const readTile = jest.fn((actor: Actor) => tiles.get(actor));
    const index = new ActorSpatialIndex();
    for (const actor of [crossing, nearby, unresolved, excluded]) index.register(actor);

    expect(index.nearby({ x: 7, y: 1 }, 1, readTile)).toEqual([nearby, unresolved]);
    readTile.mockClear();
    expect(index.nearby({ x: 7, y: 1 }, 1, readTile)).toEqual([nearby, unresolved]);
    expect(readTile).not.toHaveBeenCalled();

    tiles.set(crossing, { x: 7, y: 1 });
    index.invalidate(crossing);
    index.unregister(nearby);
    expect(index.nearby({ x: 7, y: 1 }, 1, readTile)).toEqual([crossing, unresolved]);
    expect(readTile).toHaveBeenCalledTimes(1);
  });
});
