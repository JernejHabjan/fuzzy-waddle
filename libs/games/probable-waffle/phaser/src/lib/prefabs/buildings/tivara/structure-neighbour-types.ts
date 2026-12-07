import Phaser from "phaser";

type StructureNeighbourConstructor = new (scene: Phaser.Scene) => Phaser.GameObjects.GameObject;

const structureNeighbourTypes = new Set<StructureNeighbourConstructor>();

/**
 * Registers a fortification prefab constructor so stone and wooden walls,
 * stairs, and towers recognize each other as adjacent elevated neighbors
 * without circular module imports.
 */
export function registerStructureNeighbourType(ctor: StructureNeighbourConstructor): void {
  structureNeighbourTypes.add(ctor);
}

/**
 * Returns all registered fortification prefab constructors for neighbor
 * adjacency queries.
 */
export function getStructureNeighbourTypes(): StructureNeighbourConstructor[] {
  return Array.from(structureNeighbourTypes);
}
