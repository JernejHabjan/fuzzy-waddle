import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

/** An actor emits itself when its full footprint changes without moving. */
export const ActorFootprintChangedEvent = "actor-footprint-changed";

/** Component contract for actors with dynamic tile footprints and blocking tiles (e.g. gates). */
export interface DynamicFootprintComponent {
  getFootprintTileOffsets(): readonly Vector2Simple[];
  getBlockingTileOffsets(): readonly Vector2Simple[];
}

const dynamicFootprintComponentTypes = new Set<new (...args: any[]) => DynamicFootprintComponent>();

/**
 * Registers a component constructor whose instances supply explicit tile
 * footprint and blocking offsets without introducing circular module imports.
 */
export function registerDynamicFootprintComponent(ctor: new (...args: any[]) => DynamicFootprintComponent): void {
  dynamicFootprintComponentTypes.add(ctor);
}

/** Returns all registered dynamic footprint component constructors. */
export function getDynamicFootprintComponentTypes(): readonly (new (...args: any[]) => DynamicFootprintComponent)[] {
  return Array.from(dynamicFootprintComponentTypes);
}
