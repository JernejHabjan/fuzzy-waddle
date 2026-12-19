import type Phaser from "phaser";

/**
 * Emitted by {@link FogOfWarComponent} when an actor's effective local fog-of-war visibility changes.
 */
export interface FogActorVisibilityChangedEvent {
  readonly actor: Phaser.GameObjects.GameObject;
  readonly visible: boolean;
}
