import Phaser from "phaser";
import { getActorComponent } from "../../../data/actor-component";
import { AudioActorComponent } from "../../../entity/components/actor-audio/audio-actor-component";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";

/**
 * Plays a critter's configured `SoundType.Select` audio spatially when clicked
 * and removes the pointer listener automatically when the GameObject is destroyed.
 */
export function bindCritterClickAudio(gameObject: Phaser.GameObjects.GameObject): void {
  const onPointerDown = () => {
    if (!gameObject.active) return;
    getActorComponent(gameObject, AudioActorComponent)?.playSpatialCustomSound(SoundType.Select);
  };

  gameObject.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onPointerDown);
  gameObject.once(Phaser.GameObjects.Events.DESTROY, () => {
    gameObject.off(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, onPointerDown);
  });
}
